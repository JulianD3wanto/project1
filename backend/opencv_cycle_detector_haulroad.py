"""
Cycle detector for haul road POV camera (mounted on excavator).

This camera looks down from the excavator cab at the arm/bucket/ground.
The cycle is detected by tracking:
  1. Dark soil/rock pixels fill the frame (digging/scooping)
  2. Orange truck pixels appear (swinging to dump)
  3. Truck pixels peak and soil decreases (dumping complete)
  4. Truck pixels disappear, soil returns (swinging back)

One complete cycle: soil->truck->dump->back = 1 count.
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np


def preprocess(video_path, output_path):
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        raise RuntimeError(f'Cannot open: {video_path}')

    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    W = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    H = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))

    # Background subtractor for arm/bucket motion
    bg_sub = cv2.createBackgroundSubtractorMOG2(history=100, varThreshold=30, detectShadows=False)

    state = 'digging'
    cycles = []
    last_cycle = -999.0
    truck_was_visible = False
    truck_peak_seen = False
    COOLDOWN = 6.0
    TRUCK_ORANGE_THRESHOLD = 3000  # min orange pixels to consider truck visible
    DARK_RATIO_SOIL = 0.20  # min dark ratio for soil presence
    SOIL_DROP_RATIO = 0.15  # how much dark ratio must drop to indicate dump

    initial_dark = None  # baseline dark ratio when digging
    timeline = []
    frame_idx = 0

    while True:
        ok, frame = cap.read()
        if not ok:
            break

        ts = frame_idx / fps

        # Analyze frame
        hsv = cv2.cvtColor(frame, cv2.COLOR_BGR2HSV)
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)

        # Orange truck pixels (yellow-orange range)
        orange_mask = cv2.inRange(hsv, (10, 80, 120), (25, 255, 255))
        orange_count = cv2.countNonZero(orange_mask)

        # Dark soil/rock pixels
        dark_ratio = float(np.mean(gray < 80))

        # Motion (arm/bucket movement)
        small = cv2.resize(frame, (320, 180))
        mask = bg_sub.apply(small, learningRate=0.01)
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
        mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)
        motion_sum = float(np.mean(mask > 0))

        # Track truck visibility
        truck_visible = orange_count > TRUCK_ORANGE_THRESHOLD

        event = None

        # State machine
        if state == 'digging':
            # During digging: dark soil dominates, truck not visible, arm moves
            if initial_dark is None:
                initial_dark = dark_ratio
            if truck_visible and not truck_was_visible:
                state = 'to_dump'
                truck_peak_seen = False
            # Soil leaves frame while digging = bucket is up with load
            elif dark_ratio < (initial_dark or 0.3) - SOIL_DROP_RATIO and motion_sum > 0.01:
                state = 'lifting'

        elif state == 'lifting':
            if truck_visible:
                state = 'to_dump'
                truck_peak_seen = False
            elif not truck_visible and dark_ratio < DARK_RATIO_SOIL:
                state = 'returning'

        elif state == 'to_dump':
            # Truck visible = dumping onto truck
            truck_peak_seen = True
            if not truck_visible and truck_peak_seen:
                # Truck gone = dump complete, swing back
                if ts - last_cycle > COOLDOWN:
                    cycles.append({'time': round(ts, 1), 'confidence': 0.88})
                    last_cycle = ts
                    event = cycles[-1]
                state = 'returning'
                initial_dark = dark_ratio

        elif state == 'returning':
            if dark_ratio > DARK_RATIO_SOIL and motion_sum > 0.005:
                state = 'digging'
                initial_dark = dark_ratio

        truck_was_visible = truck_visible

        timeline.append({
            'time': round(ts, 2),
            'state': state,
            'orange_px': orange_count,
            'dark_ratio': round(dark_ratio, 3),
            'motion': round(motion_sum, 4),
            'truck_visible': truck_visible
        })

        frame_idx += 1
        if frame_idx % 600 == 0:
            print(f'  {frame_idx}/{total} ({ts:.0f}s) state={state} orange={orange_count} dark={dark_ratio:.2f} cycles={len(cycles)}', flush=True)

    cap.release()
    result = {
        'algorithm': 'orange-dark-hybrid',
        'video': video_path,
        'fps': fps, 'width': W, 'height': H,
        'duration': round(total / fps, 2),
        'timeline': timeline,
        'cycles': cycles,
        'total_cycles': len(cycles)
    }
    Path(output_path).write_text(json.dumps(result, indent=1))
    print(f'Done: {len(cycles)} cycles from {frame_idx} frames -> {output_path}', flush=True)
    return result


if __name__ == '__main__':
    video = sys.argv[1] if len(sys.argv) > 1 else '../frontend/videos/haulroad.mp4'
    output = sys.argv[2] if len(sys.argv) > 2 else 'models/opencv-cycles-cam2.json'
    preprocess(video, output)
