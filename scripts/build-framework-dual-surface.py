"""Extract low-contrast board surface detail from Andrew's existing top-down
Dual USB-C photograph. This is a visual texture, not a Gerber or connectivity
reconstruction. Register visible landmarks against the source KiCad mm frame."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

root=Path(__file__).resolve().parent.parent
source=root/'assets/images/projects/framework-dual-hero-960.webp'
n,m=624,720  # 24 pixels per mm
im=Image.open(source).convert('RGB')
# Approximate photo centroids of board landmarks, listed against archived KiCad
# footprint centers. Software frame is x=-13..13 mm, y=0..30 mm.
points=[((-0.03,11.55),(497,231)),((-4.22,11.37),(431,229)),
        ((-.01,22.52),(492,377)),((.00,24.48),(492,404)),
        ((-.06,26.94),(492,437)),((-.08,28.9),(490,465)),
        ((-11.3,19.5),(325,332)),((11.3,19.5),(660,328)),
        ((-4.86,5.71),(418,152)),((6.08,4.83),(585,141)),
        ((-1.76,16.31),(469,289)),((1.93,16.31),(524,289))]
a=[];b=[]
for ((mmx,mmy),(u,v)) in points:
 x,y=((mmx+13)*24,mmy*24)
 a.extend([[x,y,1,0,0,0,-u*x,-u*y],[0,0,0,x,y,1,-v*x,-v*y]])
 b.extend([u,v])
co=np.linalg.lstsq(np.asarray(a),np.asarray(b),rcond=None)[0]
registered=im.transform((n,m),Image.Transform.PERSPECTIVE,tuple(co),Image.Resampling.BICUBIC)
rgb=np.asarray(registered).astype(np.float32)
r,g,b=rgb.transpose(2,0,1)
# Extract only green-mask pixels, excluding solder, bright lettering, shell,
# and dark parts. Use a normalized local mean to avoid all component silhouettes
# in the high-pass detail. Hidden routes aren't added.
signal=np.clip((g-r-17)/25,0,1)*np.clip((g-b-1)/13,0,1)*np.clip((g-39)/25,0,1)
mask=Image.fromarray(np.uint8(signal>0.55)*255)
mask=np.asarray(mask.filter(ImageFilter.MinFilter(7))).astype(np.float32)/255
def blur(x,radius):return np.asarray(Image.fromarray(np.uint8(np.clip(x,0,255))).filter(ImageFilter.GaussianBlur(radius))).astype(np.float32)
l=.52*g+.35*b+.13*r
high=(l-blur(l*mask,5)/np.maximum(.02,blur(mask*255,5)/255))*mask
# Only luminance modulation along photographed traces, no photographic paint.
y,x=np.indices((m,n)); borders=np.clip(np.minimum(np.minimum(x-15,n-x-15),np.minimum(y-64,m-y-19))/15,0,1)
alpha=(np.clip(abs(high)-0.7,0,19)*borders*6.2).astype('uint8')
detail=np.zeros((m,n,4),dtype='uint8')
detail[:,:,:3]=np.where(high[:,:,None]>=0,np.array([75,137,113]),np.array([10,24,21]))
detail[:,:,3]=alpha
Image.fromarray(detail).save(root/'assets/models/framework-dual-usb/photo-mask-detail.webp',lossless=True,method=6)
