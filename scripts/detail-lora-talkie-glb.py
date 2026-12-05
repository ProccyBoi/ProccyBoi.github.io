#!/usr/bin/env python3
"""Add photo-referenced visual details to the original Muzi fit GLB.

Input is the unmodified, black H1 assembly. Mesh/accessor indices and buffer
bytes for all original geometry are retained. No electrical layout is encoded.
"""
import argparse
import collections
import gzip
import json
import math
from pathlib import Path
import struct

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("input", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()
src = gzip.decompress(args.input.read_bytes())
length = struct.unpack_from("<I", src, 12)[0]
doc = json.loads(src[20:20+length])
data = bytearray(src[28+length:])
assert len(doc["nodes"]) == 4, "Use the original four-part reference assembly"

def material(name, rgb, metallic=0, rough=.5):
    i = len(doc["materials"])
    doc["materials"].append({"name": name, "pbrMetallicRoughness": {
        "baseColorFactor": [*rgb, 1], "metallicFactor": metallic, "roughnessFactor": rough}})
    return i

for case_part, colour in zip(doc["materials"][:3],
                                 [[.018,.016,.017,1],[.011,.012,.013,1],[.029,.026,.028,1]]):
    case_part["name"] = case_part["name"].split(" · ")[0] + " · black polymer"
    case_part["pbrMetallicRoughness"]["baseColorFactor"] = colour

board = doc["materials"][3]
board["name"] = "Heltec reference PCB · off-white solder mask"
board["pbrMetallicRoughness"]["baseColorFactor"] = [.69,.70,.67,1]
rubber = material("Antenna · moulded black rubber", [.017,.018,.020], rough=.7)
collar = material("Antenna · base ferrule", [.12,.12,.13], .63, .41)
pad = material("Plated header rings", [.56,.58,.58], .73, .38)
hole = material("Inside header bores", [.035,.036,.033], 0, .75)
chip = material("Semiconductor package", [.035,.039,.042], 0, .55)
metal = material("Connector and terminal metal", [.60,.62,.64], .67, .35)
ceramic = material("Passive bodies", [.44,.29,.16], 0, .58)
plastic = material("Battery socket · off-white", [.82,.79,.65], 0, .58)
mask = material("USB and battery connector recesses", [.022,.023,.024], 0, .72)
ink = material("Silkscreen · visual labels only", [.095,.105,.11], 0, .65)

class Shape:
    def __init__(self):
        self.parts = collections.defaultdict(list)

    def quad(self, m, a,b,c,d):
        nx=(b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1])
        ny=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])
        nz=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
        length = math.sqrt(nx*nx+ny*ny+nz*nz) or 1
        self.parts[m].extend((p, (nx/length,ny/length,nz/length)) for p in (a,b,c,a,c,d))

    def box(self, m, x,y,z, w,h,d):
        x0,x1=x-w/2,x+w/2; y0,y1=y-h/2,y+h/2; z0,z1=z-d/2,z+d/2
        a,b,c,e=(x0,y0,z0),(x1,y0,z0),(x1,y1,z0),(x0,y1,z0)
        A,B,C,E=((p[0],p[1],z1) for p in (a,b,c,e))
        for face in [(A,B,C,E),(e,c,b,a),(a,b,B,A),(c,e,E,C),(a,A,E,e),(b,c,C,B)]:
            self.quad(m,*face)

def lathe(s, m, cy, cz, profile, n=40):
    # Smooth normals on the moulded shell; the mounting shoulder is a
    # separate piece so its edge still reads against the black housing.
    def normal(k, angle):
        x, r = profile[max(0, k-1)]
        u, t = profile[min(len(profile)-1, k+1)]
        length = math.hypot(t-r, u-x)
        return ((r-t)/length, (u-x)*math.cos(angle)/length, (u-x)*math.sin(angle)/length)

    def vertex(k, angle):
        x, r = profile[k]
        return ((x, cy+r*math.cos(angle), cz+r*math.sin(angle)), normal(k, angle))

    for k in range(len(profile)-1):
        for i in range(n):
            a,b=i*math.tau/n,(i+1)*math.tau/n
            p,q,r,t=vertex(k,a),vertex(k,b),vertex(k+1,b),vertex(k+1,a)
            s.parts[m].extend((p,q,r,p,r,t))

# The photo shows a side-mounted rubber stub, not a whip or an internal PCB antenna.
# The exterior extends about a fifth of the enclosure length.
antenna=Shape()
lathe(antenna,collar,13.05,-3.6,[(31.25,.001),(31.25,3.14),(33.02,3.14),(33.14,3.48),(34.1,3.48),(34.25,3.73)])
lathe(antenna,rubber,13.05,-3.6,[(33.72,3.53),(34.15,3.78),(34.45,3.97),(35.2,4.06),(39.3,4.07),
 (39.45,4.07),(39.56,3.89),(39.8,3.89),(39.9,4.07),(41.06,4.07),(41.16,3.88),(41.38,3.88),
 (41.48,4.07),(43.56,4.06),(44.1,4.0),(44.68,3.84),(45.23,3.58),(45.74,3.20),
 (46.19,2.75),(46.57,2.23),(46.89,1.61),(47.09,.94),(47.17,.25),(47.18,0)])

pcb=Shape()
def ring(x,y,z,top):
    N=12
    for i in range(N):
        a,b=i*math.tau/N,(i+1)*math.tau/N
        def p(r,t,k=z):return (x+r*math.cos(t),y+r*math.sin(t),k)
        def face(m, *v):pcb.quad(m,*(v if top else v[::-1]))
        face(pad,p(.53,a),p(.89,a),p(.89,b),p(.53,b))
        k=z+(.02 if top else -.02)
        face(hole,p(.001,a,k),p(.53,a,k),p(.53,b,k),p(.001,b,k))
for i in range(18):
    for y in (-12.93,9.42):
        x=-26.9+i*2.54
        ring(x,y,2.875,True)
        ring(x,y,2.824,False)

# Harmless display model: approximate major physical packages by appearance
# in Heltec's V3 product photos. No wire, routes, functional pad mapping or
# concealed parts specific to the owner's hardware are asserted.
pcb.box(chip,-12.0,-.3,1.69,7.0,7.0,.97)
pcb.box(chip,2.4,-3.5,1.85,4.0,4.0,.88)
pcb.box(chip,-21.6,3.5,1.98,4.1,4.1,.70)
pcb.box(metal,1.1,1.1,2.25,2.5,2.0,.62)
pcb.box(metal,7.0,.6,2.25,2.0,1.62,.62)
pcb.box(metal,17.2,1.4,1.98,2.6,2.5,.85) # visible RF socket body
pcb.box(mask,17.2,1.4,1.53,1.35,1.35,.06)
pcb.box(plastic,13.5,-6.2,1.52,5.3,3.5,2.45)
pcb.box(mask,13.5,-7.75,1.65,3.7,.37,1.15)
for x in (12.95,14.06):
    pcb.box(metal,x,-7.84,1.67,.25,.39,.23)
# USB-C visible recessed face and tongue; outer shell stays original.
pcb.box(mask,-30.53,-1.75,4.39,.08,7.34,1.88)
pcb.box(chip,-30.59,-1.75,4.38,.08,5.86,.44)
for i in range(9): pcb.box(metal,-30.646,-3.87+i*.53,4.397,.05,.17,.11)
for x,y,r in [(-17.9,-5.0,4),(-17.9,5.0,4),(-8.1,5.0,5),(-7.2,-6,4),
    (-3.9,2.1,4),(-2.0,-3.8,3),(3.8,4.8,4),(8.0,-1.1,4),(10.1,2.7,3),
    (13.9,5.0,3),(17.2,-3.5,3),(-25.2,1.85,3),(-25.2,-5.55,4),(-20,-6.2,2)]:
    for i in range(r):
        py=y+i*.51
        pcb.box(ceramic,x,py,2.59,1.06,.32,.29)
        for xx in (x-.48,x+.48): pcb.box(metal,xx,py,2.56,.19,.35,.28)

# Original fit board does not contain rear silkscreen. Add only visual
# product identification, no invented pin legends.
glyphs={
 "H":["101","101","111","101","101"],"E":["111","100","110","100","111"],
 "L":["100","100","100","100","111"],"T":["111","010","010","010","010"],
 "C":["111","100","100","100","111"],"V":["101","101","101","101","010"],
 "3":["111","001","011","001","111"]}
for idx,ch in enumerate("HELTEC V3"):
    for row,line in enumerate(glyphs.get(ch,[])):
        for col,pixel in enumerate(line):
            if pixel=="1":pcb.box(ink,7.-(idx*4+col)*.20, -8.5-row*.20, 2.81, .21,.21,.025)

def append_accessor(values, include_bounds):
    offset=len(data)
    for value in values:data.extend(struct.pack("<3f",*value))
    view = len(doc["bufferViews"])
    doc["bufferViews"].append({"buffer":0,"byteOffset":offset,"byteLength":len(data)-offset,"target":34962})
    idx = len(doc["accessors"])
    a = {"bufferView":view,"componentType":5126,"count":len(values),"type":"VEC3"}
    if include_bounds:
        a.update(min=list(map(min,zip(*values))),max=list(map(max,zip(*values))))
    doc["accessors"].append(a)
    return idx

def append_shape(name, shape, parent=None):
    mesh=len(doc["meshes"])
    ps=[]
    for m,pairs in shape.parts.items():
        p,n=map(list,zip(*pairs))
        ps.append({"material":m,"attributes":{"POSITION":append_accessor(p,True),"NORMAL":append_accessor(n,False)}})
    doc["meshes"].append({"name":name,"primitives":ps})
    index=len(doc["nodes"])
    doc["nodes"].append({"name":name,"mesh":mesh})
    if parent is None:doc["scenes"][doc.get("scene",0)]["nodes"].append(index)
    else:doc["nodes"][parent].setdefault("children",[]).append(index)

append_shape("Stub antenna",antenna)
append_shape("Heltec V3 presentation details",pcb,3)
doc["buffers"][0]["byteLength"]=len(data)
j=json.dumps(doc,separators=(",", ":"),ensure_ascii=False).encode()
j+=b" "*(-len(j)%4)
out=struct.pack("<4sII",b"glTF",2,28+len(j)+len(data))+struct.pack("<I4s",len(j),b"JSON")+j+struct.pack("<I4s",len(data),b"BIN\0")+data
args.output.write_bytes(gzip.compress(out,compresslevel=9,mtime=0))
