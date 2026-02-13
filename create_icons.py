"""
Icon Generator for Comment Extractor
Creates modern comment bubble icons in different sizes
"""

try:
    from PIL import Image, ImageDraw
    print("✓ PIL/Pillow is installed")
except ImportError:
    print("❌ PIL/Pillow not found. Installing...")
    import subprocess
    import sys
    subprocess.check_call([sys.executable, "-m", "pip", "install", "pillow"])
    from PIL import Image, ImageDraw
    print("✓ Pillow installed successfully")

def create_comment_icon(size, output_path):
    """Create a modern comment bubble icon"""
    
    # Create image with transparent background
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    
    # Colors - Modern blue gradient
    if size >= 128:
        # Detailed icon for 128px
        bg_color = (26, 115, 232, 255)  # Google Blue
        accent_color = (66, 133, 244, 255)  # Lighter blue
        white = (255, 255, 255, 255)
        
        # Padding
        padding = size // 8
        
        # Main bubble (rounded rectangle)
        bubble_rect = [padding, padding, size - padding, size - padding - size//6]
        draw.rounded_rectangle(bubble_rect, radius=size//6, fill=bg_color)
        
        # Tail (triangle at bottom)
        tail_points = [
            (size//2 - size//10, size - padding - size//6),
            (size//2, size - padding),
            (size//2 + size//10, size - padding - size//6)
        ]
        draw.polygon(tail_points, fill=bg_color)
        
        # Text lines (three horizontal lines inside bubble)
        line_padding = padding + size//10
        line_width = size - 2 * line_padding
        line_height = max(2, size // 32)
        line_spacing = size // 8
        
        y_start = padding + size // 4
        
        # Line 1 (long)
        draw.rectangle([line_padding, y_start, line_padding + line_width, y_start + line_height], fill=white)
        
        # Line 2 (medium)
        y_start += line_spacing
        draw.rectangle([line_padding, y_start, line_padding + int(line_width * 0.7), y_start + line_height], fill=white)
        
        # Line 3 (short)
        y_start += line_spacing
        draw.rectangle([line_padding, y_start, line_padding + int(line_width * 0.5), y_start + line_height], fill=white)
        
    else:
        # Simplified icon for smaller sizes
        bg_color = (26, 115, 232, 255)
        white = (255, 255, 255, 255)
        
        padding = max(1, size // 10)
        
        # Main bubble
        bubble_rect = [padding, padding, size - padding, size - padding - size//5]
        draw.rounded_rectangle(bubble_rect, radius=max(2, size//8), fill=bg_color)
        
        # Tail
        tail_points = [
            (size//2 - size//8, size - padding - size//5),
            (size//2, size - padding),
            (size//2 + size//8, size - padding - size//5)
        ]
        draw.polygon(tail_points, fill=bg_color)
        
        # Only 2 lines for small icons
        if size >= 32:
            line_padding = padding + size//8
            line_width = size - 2 * line_padding
            line_height = max(1, size // 20)
            line_spacing = max(3, size // 12)
            
            y_start = padding + size // 4
            
            # Line 1
            draw.rectangle([line_padding, y_start, line_padding + line_width - size//12, y_start + line_height], fill=white)
            
            # Line 2
            y_start += line_spacing
            draw.rectangle([line_padding, y_start, line_padding + int(line_width * 0.6), y_start + line_height], fill=white)
    
    # Save
    img.save(output_path, 'PNG')
    print(f"✓ Created {output_path} ({size}x{size})")

# Create icons directory if it doesn't exist
import os
icons_dir = "icons"
os.makedirs(icons_dir, exist_ok=True)

# Generate all required sizes
print("\n🎨 Creating Comment Extractor icons...")
print("=" * 50)

create_comment_icon(16, os.path.join(icons_dir, "icon16.png"))
create_comment_icon(48, os.path.join(icons_dir, "icon48.png"))
create_comment_icon(128, os.path.join(icons_dir, "icon128.png"))

print("=" * 50)
print("✅ All icons created successfully!")
print("\nℹ️  You can now reload the extension in your browser.")
