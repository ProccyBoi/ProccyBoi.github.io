"""Render the qualitative winding from Thesis C Fig. 3.3 with Blender 4.x.

Usage: blender -b -t 8 -P scripts/render-bondwire-thesis.py -- /tmp/bondwire.png
Fig. 3.3 supplies the series-loop topology, not a turn count or pitch.
Coordinates and density are illustrative, not source CAD or a package layout.
"""
import math
import sys

import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def material(name, srgb, metal=0, roughness=.4):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    p = mat.node_tree.nodes.get("Principled BSDF")
    def linear(c):
        return c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4
    p.inputs["Base Color"].default_value = (*map(linear, srgb), 1)
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = roughness
    return mat


def box(name, size, location, mat, bevel=.015, rotation=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.rotation_euler.z = rotation
    obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new("Edge break", 'BEVEL')
        mod.width = bevel
        mod.segments = 3
        obj.modifiers.new("Weighted bevel normals", 'WEIGHTED_NORMAL')
    return obj


def strip(name, p0, p1):
    a,b = Vector(p0),Vector(p1)
    diff=b-a
    centre=(a+b)*.5
    box(name,(diff.length+.035,.102,.028),(centre.x,centre.y,.484),trace,.012,math.atan2(diff.y,diff.x))


def bond(name, x, y, z, squash):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=10, radius=1, location=(x,y,z))
    obj=bpy.context.object
    obj.name=name
    obj.scale=squash
    obj.data.materials.append(gold)
    for p in obj.data.polygons:p.use_smooth=True


def wire(index, x):
    bpy.ops.object.select_all(action='DESELECT')
    data=bpy.data.curves.new(f"Series loop {index}",'CURVE')
    data.dimensions='3D'
    data.bevel_resolution=5
    data.bevel_depth=.029
    data.resolution_u=24
    s=data.splines.new('BEZIER')
    s.bezier_points.add(4)
    locations=[(x,.76,.548),(x-.016,.59,1.18),(x-.028,.22,1.67),(x-.018,-.37,1.24),(x,-.76,.548)]
    for bp,p in zip(s.bezier_points,locations):
        bp.co=p
        bp.handle_left_type=bp.handle_right_type='AUTO'
    # A steep heel at the ball bond and a shallow sweep down to the stitch.
    s.bezier_points[0].handle_right_type='FREE'
    s.bezier_points[0].handle_right=(x,.753,.75)
    s.bezier_points[-1].handle_left_type='FREE'
    s.bezier_points[-1].handle_left=(x,-.65,.56)
    obj=bpy.data.objects.new(f"Bondwire {index}",data)
    scene.collection.objects.link(obj)
    data.materials.append(gold)
    bond(f"Ball bond {index}",x,.76,.531,(.057,.061,.033))
    bond(f"Stitch {index}",x,-.76,.522,(.047,.087,.021))


substrate=material("Cut silicon",(.32,.36,.38),.18,.44)
surface=material("Passivation",(.33,.39,.40),.28,.40)
gold=material("Bond gold",(.78,.58,.31),.82,.28)
pad=material("Bond pads",(.66,.72,.73),.6,.36)
trace=material("Top-metal interconnect",(.42,.55,.57),.62,.40)
background=material("Neutral background",(.177,.181,.181),0,.86)

box("CMOS substrate",(6.15,3.46,.42),(0,0,.252),substrate,.030)
box("Passivation face",(6.10,3.40,.045),(0,0,.467),surface,.017)
box("Ground",(200,200,.02),(0,0,-.01),background,0)

turns=12
pitch=.395
positions=[pitch*(i-(turns-1)/2) for i in range(turns)]
strip("Input feed",(-2.68,.76),(positions[0],.76))
for index,(x,nxt) in enumerate(zip(positions,positions[1:]),1):
    strip(f"Series link {index}",(x,-.76),(nxt,.76))
strip("Output feed",(positions[-1],-.76),(2.68,-.76))
for index,x in enumerate(positions,1):
    for y in [.76,-.76]:
        box(f"Pad {index} {y}",(.205,.260,.035),(x,y,.501),pad,.014)
    wire(index,x)

# Orthographic studio view: the three loops and their zig-zag return on the
# die are simultaneously visible. Broad sources reveal the wire profiles.
def aim(obj, target):
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()


def softbox(name, xyz, watts, size, tint):
    bpy.ops.object.light_add(type='AREA', location=xyz)
    obj=bpy.context.object
    obj.name=name
    obj.data.energy=watts
    obj.data.shape='DISK'
    obj.data.size=size
    obj.data.color=tint
    aim(obj,(0,0,.4))


softbox("Key",(-3.6,-4.3,7.8),720,6.2,(1.0,.95,.88))
softbox("Fill",(6.0,-.6,5.3),365,5,(.88,.95,1.0))
softbox("Long edge",(-.3,5.0,5.9),570,4.1,(1.0,.97,.90))
scene.world=bpy.data.worlds.new("Studio ambient")
scene.world.use_nodes=True
scene.world.node_tree.nodes["Background"].inputs["Color"].default_value=(.25,.25,.25,1)
scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value=.2
bpy.ops.object.camera_add(location=(2.8,-8.4,8.8))
camera=bpy.context.object
camera.data.type='ORTHO'
camera.data.ortho_scale=8.15
aim(camera,(0,0,.65))
scene.camera=camera
scene.render.engine='CYCLES'
scene.cycles.samples=64
scene.cycles.use_denoising=False
scene.render.resolution_x=1440
scene.render.resolution_y=1000
scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX'
scene.render.image_settings.file_format='PNG'
scene.render.filepath=sys.argv[sys.argv.index("--")+1] if "--" in sys.argv else "/tmp/bondwire.png"
bpy.ops.render.render(write_still=True)
