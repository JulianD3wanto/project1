"""
Extract frames from excavator.mp4 for YOLO labelling.

Usage:
    cd backend
    python extract_frames.py ../frontend/videos/excavator.mp4 --interval 0.25

Output:
    backend/dataset/frames/excavator_000001.jpg  (etc.)
    backend/dataset/classes.txt
"""
import argparse
import os
import sys
from pathlib import Path

import cv2


def extract(video_path: str, output_dir: str, interval: float = 0.25):
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        print(f"ERROR: cannot open {video_path}")
        sys.exit(1)

    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    duration = total_frames / fps
    step = max(1, int(fps * interval))

    print(f"Video : {video_path}")
    print(f"FPS   : {fps:.1f}")
    print(f"Frames: {total_frames}")
    print(f"Durasi: {duration:.1f}s")
    print(f"Extract every {interval}s (every {step} frames)")
    print(f"Output: {output_dir}")
    print()

    os.makedirs(output_dir, exist_ok=True)

    idx = 0
    saved = 0
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        if idx % step == 0:
            ts = idx / fps
            fname = f"excavator_{saved + 1:06d}.jpg"
            out_path = os.path.join(output_dir, fname)
            cv2.imwrite(out_path, frame)
            saved += 1
            if saved % 50 == 0:
                print(f"  Saved {saved} frames ... ({ts:.1f}s)")
        idx += 1

    cap.release()
    print(f"\nDone! Extracted {saved} frames to {output_dir}")
    print(f"\nNext steps:")
    print(f"  1. Open each frame in an annotation tool (CVAT / Roboflow / LabelImg)")
    print(f"  2. Annotate with these classes:")
    print(f"       0: excavator      — the excavator body")
    print(f"       1: bucket_filled  — bucket with material inside")
    print(f"       2: dump_truck     — the dump truck")
    print(f"       3: material_dumped — material falling / being dumped")
    print(f"  3. Export labels in YOLO format to backend/dataset/labels/")
    print(f"  4. Run: python train.py")


if __name__ == '__main__':
    p = argparse.ArgumentParser(description='Extract frames from video for YOLO labelling')
    p.add_argument('video', nargs='?', default='../frontend/videos/excavator.mp4', help='Path to video file')
    p.add_argument('--output', default='dataset/frames', help='Output directory for frames')
    p.add_argument('--interval', type=float, default=0.25, help='Seconds between extracted frames')
    args = p.parse_args()
    extract(args.video, args.output, args.interval)
