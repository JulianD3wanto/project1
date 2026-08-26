"""
Excavator cycle detector using vertical motion zone analysis.

Instead of centroid tracking (which fails with a moving camera), this
detector divides each frame into horizontal bands and tracks which band
has the most motion. A complete excavator cycle is:

  1. Motion concentrated in lower zone (arm reaching down to dig)
  2. Motion shifts to upper zone (arm lifting up with bucket)
  3. Motion shifts back to lower zone (arm swinging back for next scoop)

This produces a directional pattern that is camera-shake resistant.
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np


def analyze_vertical_motion(mask, h, w, num_bands=6):
    """Split frame into horizontal bands and return motion fraction per band."""
    band_h = h // num_bands
    bands = []
    for i in range(num_bands):
        y1 = i * band_h
        y2 = min((i + 1) * band_h, h)
        band_pixels = cv2.countNonZero(mask[y1:y2, :])
        total_pixels = (y2 - y1) * w
        bands.append(band_pixels / max(total_pixels, 1))
    return bands


def get_dominant_band(bands):
    """Return index of band with most motion."""
    return max(range(len(bands)), key=lambda i: bands[i])


def preprocess(video_path, output_path):
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        raise RuntimeError(f'Cannot open: {video_path}')

    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    W = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    H = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))

    bg_sub = cv2.createBackgroundSubtractorMOG2(history=120, varThreshold=40, detectShadows=False)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))

    NUM_BANDS = 6
    # State machine variables
    state = 'idle'
    prev_dominant = None
    cycles = []
    last_cycle_time = -99
    # Track which bands had dominant motion recently
    band_history = []  # list of (timestamp, dominant_band_index, motion_sum)
    MIN_GAP = 8.0  # min seconds between cycles
    MIN_SWING_FRAMES = 4  # need several frames with band shift before counting

    timeline = []
    frame_idx = 0

    while True:
        ok, frame = cap.read()
        if not ok:
            break

        ts = frame_idx / fps

        # Background subtraction
        small = cv2.resize(frame, (480, 270))
        mask = bg_sub.apply(small, learningRate=0.008)
        mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)
        mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)

        # Analyze vertical distribution of motion
        sh, sw = mask.shape
        bands = analyze_vertical_motion(mask, sh, sw, NUM_BANDS)
        dominant = get_dominant_band(bands)
        motion_sum = sum(bands)

        band_history.append((ts, dominant, motion_sum))
        if len(band_history) > 120:
            band_history.pop(0)

        event = None

        # State machine: track band transitions
        # Band 0-1 = top (arm up / lifting)
        # Band 4-5 = bottom (arm down / digging)
        # Middle bands = transition (swinging)
        is_lower = dominant >= NUM_BANDS * 0.55
        is_upper = dominant <= NUM_BANDS * 0.35
        is_middle = not is_lower and not is_upper

        if state == 'idle':
            if is_lower and motion_sum > 0.01:
                state = 'digging'
                prev_dominant = dominant
        elif state == 'digging':
            if is_upper and motion_sum > 0.01:
                state = 'lifting'
                prev_dominant = dominant
            elif is_middle and motion_sum > 0.01:
                state = 'swinging_up'
                prev_dominant = dominant
            elif motion_sum < 0.003 and len(band_history) > 20:
                state = 'idle'
        elif state in ('lifting', 'swinging_up'):
            if is_upper and motion_sum > 0.01:
                state = 'upper_hold'
            elif is_lower and motion_sum > 0.01 and ts - last_cycle_time > MIN_GAP:
                # Arm swung back down = cycle complete
                cycles.append({'time': round(ts, 1), 'confidence': 0.85})
                last_cycle_time = ts
                state = 'idle'
            elif motion_sum < 0.003:
                state = 'idle'
        elif state == 'upper_hold':
            if is_lower and motion_sum > 0.01 and ts - last_cycle_time > MIN_GAP:
                cycles.append({'time': round(ts, 1), 'confidence': 0.85})
                last_cycle_time = ts
                state = 'idle'
            elif is_middle and motion_sum > 0.01:
                state = 'swinging_down'
            elif motion_sum < 0.003 and len(band_history) > 20:
                state = 'idle'
        elif state == 'swinging_down':
            if is_lower and motion_sum > 0.01 and ts - last_cycle_time > MIN_GAP:
                cycles.append({'time': round(ts, 1), 'confidence': 0.85})
                last_cycle_time = ts
                state = 'idle'
            elif motion_sum < 0.003:
                state = 'idle'

        timeline.append({
            'time': round(ts, 2),
            'state': state,
            'bands': [round(b, 4) for b in bands],
            'dominant_band': dominant,
            'motion_sum': round(motion_sum, 5)
        })

        frame_idx += 1
        if frame_idx % 600 == 0:
            print(f'  {frame_idx}/{total} ({ts:.0f}s) state={state} dominant_band={dominant} cycles={len(cycles)}', flush=True)

    cap.release()
    result = {
        'algorithm': 'vertical-motion-band',
        'video': video_path,
        'fps': fps,
        'width': W,
        'height': H,
        'duration': round(total / fps, 2),
        'timeline': timeline,
        'cycles': cycles,
        'total_cycles': len(cycles)
    }
    Path(output_path).write_text(json.dumps(result, indent=1))
    print(f'Done: {len(cycles)} cycles from {frame_idx} frames -> {output_path}', flush=True)
    return result


if __name__ == '__main__':
    video = sys.argv[1] if len(sys.argv) > 1 else '../frontend/videos/excavator.mp4'
    output = sys.argv[2] if len(sys.argv) > 2 else 'models/opencv-cycles.json'
    preprocess(video, output)
