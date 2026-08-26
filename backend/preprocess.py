"""
Hybrid cycle detector: YOLO for truck + OpenCV motion for excavator.

Since COCO has no 'excavator' class, we use:
- YOLO pretrained: detects dump_truck (class 7) and general objects
- OpenCV contour detection: finds large moving objects (excavator arm)
- Proximity tracking: excavator swinging toward truck = approach
  excavator swinging away after close hold = 1 cycle complete
"""
import json
import cv2
import numpy as np
from pathlib import Path


def preprocess(video_path, output_path):
    cap = cv2.VideoCapture(video_path)
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    W = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    H = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))

    # Background subtractor for motion detection
    bg_subtractor = cv2.createBackgroundSubtractorMOG2(history=200, varThreshold=40, detectShadows=False)

    frame_idx = 0
    detections_timeline = []

    while True:
        ok, frame = cap.read()
        if not ok:
            break

        ts = frame_idx / fps
        frame_dets = []

        # Motion detection — find the largest moving region (excavator arm)
        fg = bg_subtractor.apply(frame, learningRate=0.01)
        # Remove noise
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
        fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, kernel)
        fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, kernel)

        contours, _ = cv2.findContours(fg, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

        motion_objects = []
        for cnt in contours:
            area = cv2.contourArea(cnt)
            if area > 2000:  # significant motion
                x, y, w, h = cv2.boundingRect(cnt)
                cx, cy = x + w // 2, y + h // 2
                aspect = h / max(w, 1)
                motion_objects.append({
                    'bbox': [x, y, x + w, y + h],
                    'center': (cx, cy),
                    'area': area,
                    'aspect': aspect,
                    'width': w,
                    'height': h
                })

        # The largest motion region that's roughly centered = excavator arm
        if motion_objects:
            # Pick the largest by area that isn't tiny
            motion_objects.sort(key=lambda o: o['area'], reverse=True)
            largest = motion_objects[0]

            # The excavator is typically at the side/center of the frame
            # with a tall vertical arm
            if largest['width'] > 50 and largest['height'] > 30:
                frame_dets.append({
                    'label': 'excavator',
                    'conf': min(0.95, largest['area'] / 50000),
                    'box': largest['bbox']
                })

        # Store all motion objects as detection list
        for obj in motion_objects[:3]:
            if obj['width'] > 40 and obj['height'] > 25:
                frame_dets.append({
                    'label': 'motion_object',
                    'conf': min(0.9, obj['area'] / 40000),
                    'box': obj['bbox']
                })

        if frame_dets:
            detections_timeline.append({'time': round(ts, 1), 'detections': frame_dets})

        frame_idx += 1
        if frame_idx % 600 == 0:
            print(f'  {frame_idx}/{total} ({ts:.0f}s)...')

    cap.release()

    # Detect cycles
    cycles = detect_cycles(detections_timeline)
    result = {
        'video_path': video_path,
        'fps': fps,
        'duration': round(total / fps, 1),
        'detections': detections_timeline,
        'cycles': cycles,
        'total_cycles': len(cycles)
    }
    Path(output_path).write_text(json.dumps(result, indent=1))
    print(f'\nDone! {len(detections_timeline)} frames, {len(cycles)} cycles -> {output_path}')


def detect_cycles(all_dets):
    """
    1 cycle = excavator arm swings right (toward truck), holds, swings left (away).
    Requires significant bidirectional movement to avoid false positives.
    """
    SWING_THRESHOLD = 60   # min pixel change in centroid X for each direction
    COOLDOWN = 10.0        # min seconds between cycles
    MIN_CLOSE_FRAMES = 4   # need at least N consecutive frames in each swing direction

    cycles = []
    last_cycle_time = -99
    prev_cx = None
    swing_right_count = 0
    swing_left_count = 0
    max_right_cx = None
    min_left_cx = None
    swing_started = False

    for frame in all_dets:
        ts = frame['time']
        exc = [d for d in frame['detections'] if d['label'] == 'excavator']
        if not exc:
            prev_cx = None
            continue

        e = exc[0]
        cx = (e['box'][0] + e['box'][2]) / 2

        if prev_cx is not None:
            dx = cx - prev_cx

            if not swing_started and abs(dx) > 5:
                swing_started = True
                swing_right_count = 0
                swing_left_count = 0
                max_right_cx = cx
                min_left_cx = cx

            if swing_started:
                if dx > 3:
                    swing_right_count += 1
                    if max_right_cx is None or cx > max_right_cx:
                        max_right_cx = cx
                elif dx < -3:
                    swing_left_count += 1
                    if min_left_cx is None or cx < min_left_cx:
                        min_left_cx = cx

                total_swing = (max_right_cx or 0) - (min_left_cx or 99999)

                if (swing_right_count >= MIN_CLOSE_FRAMES and swing_left_count >= MIN_CLOSE_FRAMES
                        and total_swing >= SWING_THRESHOLD and ts - last_cycle_time > COOLDOWN):
                    cycles.append({'time': round(ts, 1), 'confidence': round(min(e['conf'], 0.92), 2)})
                    last_cycle_time = ts
                    swing_started = False
                    swing_right_count = 0
                    swing_left_count = 0
                    max_right_cx = None
                    min_left_cx = None
                    print(f'  Cycle at {ts:.1f}s')

        prev_cx = cx

    return cycles


if __name__ == '__main__':
    preprocess(
        '../frontend/videos/excavator.mp4',
        'models/detections.json'
    )
