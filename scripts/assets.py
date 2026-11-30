"""The site's pictures and the meadow's sound, made from the avatar, the meadow, the profile photo and
a recording of birdsong.

The avatar becomes the favicon and the touch icon, and sits in the link preview, which is drawn as a Zed
window in One Dark. The meadow with its words is the README banner; without them it is the backdrop the
page falls away to (src/assets/meadow.jpg), where the words are set as live text instead. The avatar,
whole, and the photo are the faces on the previews of the profiles the contact links go to. The sound
is the recording without its silent start and end, which plays on a loop over the meadow; it takes
ffmpeg.

    python3 -m pip install pillow
    python3 scripts/assets.py --avatar avatar.jpg --meadow meadow.jpg --sky meadow-without-words.jpg \
      --photo photo.jpg --sound birdsong.mp3

Writes src/assets/favicon.png, apple-touch-icon.png, og.png, meadow.jpg, avatar.jpg, photo.jpg and
meadow.mp3, and assets/banner.jpg.
"""

import argparse
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FONT = ROOT / 'node_modules/@fontsource-variable/fira-code/files/fira-code-latin-wght-normal.woff2'

# Zed's One Dark
BG = '#282c33'
CHROME = '#3b414d'
BORDER = '#464b57'
FG = '#dce0e5'
MUTED = '#a9afbc'
FAINT = '#878a98'
ACCENT = '#74ade8'

# Head and shoulders out of the 512px avatar: the face still reads at 16px
FACE = (106, 0, 456, 350)


def font(size, weight):
    f = ImageFont.truetype(str(FONT), size)
    f.set_variation_by_axes([weight])
    return f


def icons(avatar, out):
    face = avatar.crop(FACE)
    face.resize((96, 96), Image.LANCZOS).save(out / 'favicon.png', optimize=True)
    face.resize((180, 180), Image.LANCZOS).save(out / 'apple-touch-icon.png', optimize=True)


def preview(avatar, path):
    """The link preview: a One Dark editor window with the name in it and the avatar beside."""
    W, H = 1200, 630
    im = Image.new('RGB', (W, H), BG)
    d = ImageDraw.Draw(im)

    d.rectangle((0, 0, W, 52), fill=CHROME)
    d.line((0, 52, W, 52), fill=BORDER, width=1)
    d.text((40, 26), 'alexis-reillo', font=font(20, 500), fill=MUTED, anchor='lm')
    d.text((40 + font(20, 500).getlength('alexis-reillo  '), 26), 'main', font=font(20, 400), fill=FAINT, anchor='lm')

    d.rectangle((0, H - 44, W, H), fill=CHROME)
    d.line((0, H - 44, W, H - 44), fill=BORDER, width=1)
    small = font(18, 400)
    d.text((40, H - 22), 'README.md', font=small, fill=MUTED, anchor='lm')
    d.text((W - 40, H - 22), 'Ln 1, Col 1   UTF-8   Markdown', font=small, fill=FAINT, anchor='rm')

    name = font(76, 600)
    d.text((72, 270), 'Alexis Reillo', font=name, fill=FG, anchor='ls')
    x = 72 + name.getlength('Alexis Reillo') + 10
    d.rectangle((x, 196, x + 5, 286), fill=ACCENT)
    d.text((72, 345), 'Product Engineer', font=font(34, 400), fill=MUTED, anchor='ls')
    d.text((72, 420), '// alexisreillo.dev', font=font(24, 400), fill=FAINT, anchor='ls')

    side = 300
    face = avatar.crop(FACE).resize((side, side), Image.LANCZOS)
    mask = Image.new('L', (side, side), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, side - 1, side - 1), radius=18, fill=255)
    left, top = W - side - 96, 52 + (H - 52 - 44 - side) // 2
    im.paste(face, (left, top), mask)
    d.rounded_rectangle((left - 1, top - 1, left + side, top + side), radius=19, outline=BORDER, width=2)

    im.save(path, optimize=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--avatar', type=Path, required=True)
    parser.add_argument('--meadow', type=Path, required=True, help='the meadow with "actually, i can" on it')
    parser.add_argument('--sky', type=Path, required=True, help='the same meadow without the words')
    parser.add_argument('--photo', type=Path, required=True, help='the LinkedIn photo, cropped square')
    parser.add_argument('--sound', type=Path, required=True, help='the birdsong recording')
    args = parser.parse_args()

    out = ROOT / 'src/assets'
    avatar = Image.open(args.avatar).convert('RGB')
    icons(avatar, out)
    preview(avatar, out / 'og.png')
    # Shown at up to 56px, so twice that is plenty
    avatar.resize((112, 112), Image.LANCZOS).save(out / 'avatar.jpg', quality=88)
    Image.open(args.photo).convert('RGB').resize((112, 112), Image.LANCZOS).save(out / 'photo.jpg', quality=88)

    banner = Image.open(args.meadow).convert('RGB')
    banner.thumbnail((2000, 2000), Image.LANCZOS)
    banner.save(ROOT / 'assets/banner.jpg', quality=85, optimize=True, progressive=True)

    # Kept at full size: the site serves it through Astro, which compresses it
    Image.open(args.sky).convert('RGB').save(out / 'meadow.jpg', quality=90, optimize=True)

    # 0:05 to 4:30 of the recording, which is silence either side. Its loudness swings thirtyfold, from a
    # near-silent start to loud birdsong and back, so it's evened out to sit level in the background: the
    # birds' peaks squeezed, the loudness smoothed over a quarter of a minute, then held at -24 LUFS within
    # 3 LU. Half a second's fade at each end
    level = ','.join([
        'acompressor=threshold=-26dB:ratio=3:attack=20:release=400',
        'dynaudnorm=f=500:g=31:p=0.5:m=4',
        'loudnorm=I=-24:LRA=3:TP=-6',
        'afade=t=in:d=0.5,afade=t=out:st=264.5:d=0.5',
    ])
    subprocess.run(
        ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-ss', '5', '-to', '270', '-i', str(args.sound),
         '-af', level, '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '96k', str(out / 'meadow.mp3')],
        check=True,
    )


if __name__ == '__main__':
    main()
