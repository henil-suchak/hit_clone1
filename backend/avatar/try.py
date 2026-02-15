import cv2
import os
import random

# Path to the lip images
IMAGE_DIR = r"..\..\proper_cuts"
# In case running from the root instead
if not os.path.exists(IMAGE_DIR):
    IMAGE_DIR = "proper_cuts"

# Dynamic mapping builder
mapping = {}
frames = {}

print(f"Loading images from: {os.path.abspath(IMAGE_DIR)}")

for filename in os.listdir(IMAGE_DIR):
    if filename.endswith(".png"):
        img_path = os.path.join(IMAGE_DIR, filename)
        img = cv2.imread(img_path)
        if img is not None:
            # Add to frames collection
            frames[filename] = img
            
            # Parse letters from filename (e.g., "a_i.png" -> ['a', 'i'])
            prefix = filename.split(".")[0]
            letters = prefix.split("_")
            for letter in letters:
                if len(letter) == 1:
                    mapping[letter] = filename

# Default fallback (usually a closed mouth: m_b.png or p.png)
DEFAULT_IMAGE = "m_b.png" if "m_b.png" in frames else (list(frames.keys())[0] if frames else None)

text = input("Enter phrase: ").lower()

for ch in text:
    if ch.isalpha():
        img_name = mapping.get(ch, DEFAULT_IMAGE)
        frame = frames.get(img_name)
    else:
        # Pause or slightly open mouth for spaces/punctuation
        frame = frames.get(DEFAULT_IMAGE)

    if frame is not None:
        cv2.imshow("Avatar - Lip Sync Test", frame)
    
    # Wait time (ms) - adjust for speech speed
    cv2.waitKey(200)

print("Animation finished. Press any key to close window.")
cv2.waitKey(0)
cv2.destroyAllWindows()
print("Done.")
