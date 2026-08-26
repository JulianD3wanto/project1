"""
YOLO excavator cycle detector.

The auto-label training data reliably learns excavator + dump_truck. Bucket and
material classes are not inferred from COCO auto-labels, so this detector uses
YOLO object positions plus a conservative motion/proximity state machine:

  excavator at dig position -> excavator moves toward dump truck
  -> stays close to truck (dump window) -> returns away
  = one scoop + dump cycle

For maximum production accuracy, label bucket_filled and material_dumped and use
those classes in the stricter semantic state machine.
"""
import argparse
import json
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Optional


@dataclass
class Detection:
    label: str
    confidence: float
    xyxy: List[float]


class CycleDetector:
    IDLE = 'idle'
    DIGGING = 'digging'
    LIFTING = 'lifting'
    SWINGING = 'swinging'
    DUMPING = 'dumping'
    RETURNING = 'returning'

    def __init__(self, confidence: float = 0.45):
        self.state = self.IDLE
        self.cycles = 0
        self.confidence = confidence
        self.last_state_time = 0.0
        self.prev_excavator = None
        self.close_since = None
        self.away_since = None
        self.min_phase_seconds = 0.5
        self.close_distance_ratio = 0.42
        self.away_distance_ratio = 0.52
        self.dump_hold_seconds = 1.0
        self.return_hold_seconds = 0.8

    @staticmethod
    def center(box):
        x1, y1, x2, y2 = box
        return ((x1 + x2) / 2, (y1 + y2) / 2)

    @staticmethod
    def normalized_distance(a, b, frame_width=1920, frame_height=1080):
        ax, ay = CycleDetector.center(a)
        bx, by = CycleDetector.center(b)
        dx = (ax - bx) / frame_width
        dy = (ay - by) / frame_height
        return (dx * dx + dy * dy) ** 0.5

    def transition(self, state, timestamp):
        previous = self.state
        if previous != state:
            self.state = state
            self.last_state_time = timestamp
            print(json.dumps({
                'type': 'cycle:state', 'state': state, 'previous': previous,
                'timestamp': timestamp
            }), flush=True)

    def update(self, detections: List[Detection], timestamp: float) -> Optional[Dict]:
        valid = [d for d in detections if d.confidence >= self.confidence]
        excavators = [d for d in valid if d.label == 'excavator']
        trucks = [d for d in valid if d.label == 'dump_truck']
        if not excavators or not trucks:
            return None

        # The largest/highest-confidence instances are the operational pair.
        excavator = max(excavators, key=lambda d: d.confidence * (d.xyxy[2] - d.xyxy[0]))
        truck = max(trucks, key=lambda d: d.confidence * (d.xyxy[2] - d.xyxy[0]))
        distance = self.normalized_distance(excavator.xyxy, truck.xyxy)
        ex_cx, ex_cy = self.center(excavator.xyxy)

        moving_toward = False
        moving_away = False
        if self.prev_excavator:
            old_x, old_y = self.prev_excavator
            delta_x = ex_cx - old_x
            delta_y = ex_cy - old_y
            # Direction is supporting evidence only; close/away hysteresis prevents noise.
            moving_toward = distance < self.close_distance_ratio and (abs(delta_x) + abs(delta_y)) > 1.0
            moving_away = distance > self.away_distance_ratio and (abs(delta_x) + abs(delta_y)) > 1.0
        self.prev_excavator = (ex_cx, ex_cy)

        event = None
        elapsed = timestamp - self.last_state_time

        if self.state == self.IDLE:
            self.transition(self.DIGGING, timestamp)
        elif self.state == self.DIGGING:
            if distance < self.close_distance_ratio and moving_toward:
                self.close_since = timestamp
                self.transition(self.LIFTING, timestamp)
        elif self.state == self.LIFTING:
            if distance < self.close_distance_ratio:
                self.close_since = self.close_since or timestamp
                if timestamp - self.close_since >= self.min_phase_seconds:
                    self.transition(self.SWINGING, timestamp)
            elif elapsed > 5:
                self.transition(self.DIGGING, timestamp)
        elif self.state == self.SWINGING:
            # Excavator must remain close to the truck for a dump window.
            if distance < self.close_distance_ratio:
                self.close_since = self.close_since or timestamp
                if timestamp - self.close_since >= self.dump_hold_seconds:
                    self.transition(self.DUMPING, timestamp)
            elif distance > self.away_distance_ratio:
                self.transition(self.RETURNING, timestamp)
        elif self.state == self.DUMPING:
            if distance > self.away_distance_ratio:
                self.away_since = self.away_since or timestamp
                if timestamp - self.away_since >= self.return_hold_seconds:
                    self.cycles += 1
                    event = {
                        'type': 'cycle:detected', 'cycle': self.cycles,
                        'confidence': min(excavator.confidence, truck.confidence),
                        'timestamp': timestamp,
                        'sequence': ['excavator_dig', 'approach_dump_truck', 'dump_hold', 'return']
                    }
                    print(json.dumps(event), flush=True)
                    self.close_since = None
                    self.away_since = None
                    self.transition(self.RETURNING, timestamp)
        elif self.state == self.RETURNING:
            if distance > self.away_distance_ratio:
                if elapsed >= self.min_phase_seconds:
                    self.transition(self.DIGGING, timestamp)
            else:
                self.away_since = None

        return event


def run(video_path: str, model_path: str, json_events: bool = False):
    try:
        import cv2
        from ultralytics import YOLO
    except ImportError as exc:
        print(f'ERROR: missing dependency: {exc}', file=sys.stderr)
        return 1
    if not Path(model_path).exists():
        print(f'ERROR: model not found: {model_path}', file=sys.stderr)
        return 1

    model = YOLO(model_path)
    detector = CycleDetector()
    cap = cv2.VideoCapture(video_path)
    fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    frame_index = 0
    skip = 15  # process 1 frame every 15 (~2fps) for speed on CPU

    while True:
        ok, frame = cap.read()
        if not ok:
            break
        if frame_index % skip != 0:
            frame_index += 1
            continue
        # Resize for speed on CPU
        small = cv2.resize(frame, (160, 90))
        result = model(small, verbose=False, conf=0.45, imgsz=160)[0]
        detections = []
        for box in result.boxes:
            cls = int(box.cls[0])
            detections.append(Detection(result.names[cls], float(box.conf[0]), box.xyxy[0].tolist()))
        event = detector.update(detections, frame_index / fps)
        if event and not json_events:
            print(f"Cycle #{event['cycle']} complete")
        frame_index += 1

    cap.release()
    print(json.dumps({'type': 'cycle:summary', 'cycles': detector.cycles}), flush=True)
    return 0


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--video', default='../frontend/videos/excavator.mp4')
    p.add_argument('--model', default='models/excavator-cycle.pt')
    p.add_argument('--json-events', action='store_true')
    a = p.parse_args()
    raise SystemExit(run(a.video, a.model, a.json_events))
