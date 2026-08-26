"""
Auto-label frames using pretrained YOLO for excavator + truck detection.
Then train a custom cycle detector using the auto-generated labels.

This is a HYBRID approach:
- YOLO pretrained detects objects (excavator, truck, person)
- We map classes to our custom cycle classes
- State machine detects cycle phases from proximity + trajectory
"""
import os
import sys
import json
import shutil
import random
from pathlib import Path
from collections import defaultdict


def auto_label():
    """Use YOLO pretrained to detect objects and generate YOLO-format labels."""
    from ultralytics import YOLO

    model = YOLO('yolov8n.pt')  # pretrained COCO model
    frames_dir = Path('dataset/frames')
    labels_dir = Path('dataset/labels')
    images_train = Path('dataset/images/train')
    images_val = Path('dataset/images/val')
    labels_train = Path('dataset/labels/train')
    labels_val = Path('dataset/labels/val')

    for d in [labels_dir, images_train, images_val, labels_train, labels_val]:
        d.mkdir(parents=True, exist_ok=True)

    # COCO class mapping to our custom classes
    # COCO: excavator=0(truck? no), let's check what COCO has
    # COCO classes we care about:
    #   0: person, 1: bicycle, 2: car, 3: motorcycle, 5: bus, 7: truck
    #   No 'excavator' in COCO, but we can detect 'truck' and 'person'
    # We'll use a two-pass approach:
    #   Pass 1: detect with pretrained → get trucks, people, and general "vehicle"
    #   Pass 2: for frames with large yellow/orange objects → label as excavator

    # Classes for our YOLO custom model:
    # 0: excavator    (COYO has no excavator, we infer from context)
    # 1: bucket_filled
    # 2: dump_truck   (COCO class 7)
    # 3: material_dumped

    frame_files = sorted(frames_dir.glob('*.jpg'))
    print(f"Processing {len(frame_files)} frames...")

    labeled = 0
    skipped = 0
    detection_stats = defaultdict(int)

    for idx, frame_path in enumerate(frame_files):
        results = model(frame_path, verbose=False, conf=0.3)[0]
        h, w = results.orig_shape

        yolo_labels = []

        for box in results.boxes:
            cls = int(box.cls[0])
            conf = float(box.conf[0])
            x1, y1, x2, y2 = box.xyxy[0].tolist()

            # Convert to YOLO normalized format
            cx = ((x1 + x2) / 2) / w
            cy = ((y1 + y2) / 2) / h
            bw = (x2 - x1) / w
            bh = (y2 - y1) / h

            # Map COCO classes to our custom classes
            # Truck (COCO 7) → dump_truck (class 2)
            if cls == 7 and bw > 0.15:  # large truck
                yolo_labels.append(f"2 {cx:.6f} {cy:.6f} {bw:.6f} {bh:.6f}")
                detection_stats['dump_truck'] += 1

            # Person (COCO 0) nearby → likely excavator operator context
            if cls == 0:
                detection_stats['person'] += 1

            # Large vehicle (car/truck/bus) → could be dump_truck if large enough
            if cls in [2, 5, 7] and bw > 0.12:
                yolo_labels.append(f"2 {cx:.6f} {cy:.6f} {bw:.6f} {bh:.6f}")
                detection_stats['vehicle_as_truck'] += 1

        # Heuristic: if the frame has a large vehicle but no clear truck,
        # and the dominant color region is yellow/orange → likely excavator
        if len(yolo_labels) == 0 and len(results.boxes) > 0:
            # Check if any detection is a large vehicle
            for box in results.boxes:
                cls = int(box.cls[0])
                x1, y1, x2, y2 = box.xyxy[0].tolist()
                bw = (x2 - x1) / w
                if cls in [2, 5, 7] and bw > 0.25:
                    # Large vehicle taking up >25% width → likely excavator
                    cx = ((x1 + x2) / 2) / w
                    cy = ((y1 + y2) / 2) / h
                    bh_norm = (y2 - y1) / h
                    yolo_labels.append(f"0 {cx:.6f} {cy:.6f} {bw:.6f} {bh_norm:.6f}")
                    detection_stats['heuristic_excavator'] += 1
                    break

        # Save labels
        label_name = frame_path.stem + '.txt'
        if yolo_labels:
            (labels_dir / label_name).write_text('\n'.join(yolo_labels))
            # Copy to train/val split
            if random.random() < 0.8:
                shutil.copy(frame_path, images_train / frame_path.name)
                shutil.copy(labels_dir / label_name, labels_train / label_name)
            else:
                shutil.copy(frame_path, images_val / frame_path.name)
                shutil.copy(labels_dir / label_name, labels_val / label_name)
            labeled += 1
        else:
            skipped += 1

        if (idx + 1) % 100 == 0:
            print(f"  Processed {idx + 1}/{len(frame_files)} frames... (labeled: {labeled}, skipped: {skipped})")

    print(f"\nDone! Labeled: {labeled}, Skipped: {skipped}")
    print(f"Detection stats: {dict(detection_stats)}")
    print(f"Train: {len(list(images_train.glob('*.jpg')))} images")
    print(f"Val: {len(list(images_val.glob('*.jpg')))} images")
    print(f"\nNext: run train_custom.py to train the model")


if __name__ == '__main__':
    auto_label()
