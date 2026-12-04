"""Procedural NAO V6 illustration. Blender 4.2+, no imported logos or CAD.
The dimensions are indicative; not a manufacturer or team CAD asset.
Reference: https://aldebaran.com/wp-content/uploads/2024/12/NAO6-DatasheetEN.pdf
"""
import bpy, gzip, math, subprocess, sys
from mathutils import Vector
from pathlib import Path
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
out=Path(sys.argv[-1]).resolve()
out.mkdir(parents=True,exist_ok=True)

def mat(name,color,rough=.31,metal=.0):
    m=bpy.data.materials.new(name); m.diffuse_color=(*color,1)
    m.use_nodes=True
    p=m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value=(*color,1)
    p.inputs["Roughness"].default_value=rough
    p.inputs["Metallic"].default_value=metal
    return m

shell=mat("Pearl polymer",(.70,.72,.71))
accent=mat("Slate blue shells",(.060,.165,.235),.30)
rubber=mat("Dark joint covers",(.035,.045,.05),.52)
lens=mat("Smoked optical inserts",(.007,.016,.025),.11,.23)
rim=mat("Neutral rims",(.25,.29,.29),.28,.38)
lit=mat("Pale eye inserts",(.25,.53,.69),.23)
body=[]
def finish(o,name,m):
    o.name=name; o.data.materials.append(m)
    for p in o.data.polygons: p.use_smooth=True
    body.append(o)
    return o
def egg(name,loc,sca,m):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28,ring_count=16,location=loc)
    o=bpy.context.object;o.scale=sca
    return finish(o,name,m)
def loft(name,levels,m,x=0):
    """Smooth ring loft. Levels: height, depth centre, half-width, half-depth."""
    n=32; vv=[]; ff=[]
    for z,y,rx,ry in levels:
        vv += [(rx*math.cos(2*math.pi*i/n),y+ry*math.sin(2*math.pi*i/n),z) for i in range(n)]
    for j in range(len(levels)-1):
        ff += [(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for i in range(n)]
    ff += [tuple(reversed(range(n))),tuple(range((len(levels)-1)*n,len(levels)*n))]
    md=bpy.data.meshes.new(name);md.from_pydata(vv,[],ff);md.update()
    o=bpy.data.objects.new(name,md);bpy.context.collection.objects.link(o)
    o.location.x=x
    mod=o.modifiers.new("Smooth moulded finish","SUBSURF");mod.levels=2;mod.render_levels=2
    return finish(o,name,m)
def cyl(name,loc,rad,depth,m,axis=(0,-1,0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=32,radius=rad,depth=depth,location=loc)
    o=bpy.context.object;o.rotation_mode='QUATERNION'
    o.rotation_quaternion=Vector(axis).to_track_quat('Z','Y')
    b=o.modifiers.new("Radii","BEVEL");b.width=min(rad*.22,.002);b.segments=3
    o.modifiers.new("Weighted normals","WEIGHTED_NORMAL")
    return finish(o,name,m)
def link(name,a,b,w0,w1,d,m):
    delta=Vector(b)-Vector(a); L=delta.length
    o=loft(name,[(0,0,w0*.28,d*.3),(.06*L,0,w0,d*.95),(.20*L,0,w0,d),
      (.72*L,0,w1,d*.88),(.94*L,0,w1*.83,d*.72),(L,0,w1*.23,d*.25)],m)
    o.location=a;o.rotation_mode='QUATERNION';o.rotation_quaternion=delta.to_track_quat('Z','Y')
    return o

# Outer pieces jointly sculpted from reference proportions, with neutral pose.
loft("Chest shell",[(.267,.003,.038,.021),(.277,.006,.061,.039),
 (.315,.014,.078,.051),(.367,.008,.093,.059),(.403,.005,.091,.049),
 (.432,.005,.063,.031),(.438,.005,.038,.021)],shell)
loft("Rear pack",[(.280,.040,.034,.014),(.296,.052,.056,.025),(.358,.053,.064,.027),
 (.405,.035,.060,.028),(.428,.020,.040,.013)],accent)
loft("Pelvis shell",[(.214,.013,.023,.018),(.233,.006,.048,.032),
 (.249,.008,.061,.036),(.274,.005,.058,.029),(.289,.004,.033,.021)],shell)
egg("Neck core",(0,-.001,.447),(.032,.030,.024),rubber)
loft("Head shell",[(.445,-.006,.031,.025),(.457,-.011,.050,.043),
 (.479,-.013,.065,.052),(.514,-.008,.070,.055),(.548,.001,.062,.052),
 (.565,.009,.042,.039),(.574,.012,.018,.019)],shell)

for side in (-1,1):
    p="Left" if side<0 else "Right"
    x=side
    cyl(p+" ear gasket",(x*.065,.011,.505),.028,.009,rubber,(x,0,0))
    cyl(p+" ear shell",(x*.071,.011,.505),.026,.010,accent,(x,0,0))
    cyl(p+" ear centre",(x*.077,.011,.505),.018,.0015,shell,(x,0,0))
    for i in range(10):
        a=2*math.pi*i/10
        egg(p+" ear indicator "+str(i),(x*.077,.011+.021*math.cos(a),.505+.021*math.sin(a)),(.0009,.0015,.0015),lit)
    eye=egg(p+" eye gasket",(x*.031,-.058,.514),(.0172,.0048,.0215),rim)
    eye.rotation_euler[2]=x*.27
    eye=egg(p+" eye ring",(x*.031,-.062,.514),(.015,.0038,.018),lit)
    eye.rotation_euler[2]=x*.27
    eye=egg(p+" dark eye",(x*.031,-.0649,.514),(.0118,.0034,.0143),lens)
    eye.rotation_euler[2]=x*.33
    # shoulders, elbows and wrists keep separable shells at the joints
    egg(p+" shoulder shell",(x*.101,.003,.393),(.037,.043,.039),accent)
    egg(p+" shoulder ring",(x*.111,-.001,.382),(.033,.031,.031),rubber)
    link(p+" upper arm",(x*.112,.002,.398),(x*.135,-.004,.315),.029,.022,.030,shell)
    egg(p+" elbow bearing",(x*.133,-.005,.313),(.026,.027,.026),rubber)
    link(p+" forearm",(x*.134,-.005,.312),(x*.138,-.031,.227),.025,.018,.026,shell)
    egg(p+" forearm inset",(x*.144,-.021,.277),(.012,.025,.032),accent)
    egg(p+" wrist",(x*.138,-.031,.225),(.017,.017,.018),rubber)
    hand=egg(p+" palm",(x*.140,-.039,.210),(.020,.019,.026),shell)
    for i in range(3):
        finger=egg(p+" finger "+str(i),(x*(.126+i*.011),-.048,.185+(.002 if i!=1 else 0)),(.0056,.0085,.0142),rubber)
        finger.rotation_euler[0]=.29
    egg(p+" thumb",(x*.121,-.035,.202),(.007,.009,.014),shell)
    # compact leg casings, exposed joint seams, wide flat articulated boots
    egg(p+" hip joint",(x*.049,.002,.229),(.031,.034,.032),rubber)
    link(p+" thigh",(x*.048,.000,.234),(x*.052,-.016,.143),.033,.027,.035,shell)
    egg(p+" knee bearing",(x*.052,-.012,.141),(.029,.030,.029),rubber)
    egg(p+" knee cap",(x*.052,-.035,.143),(.023,.013,.027),shell)
    link(p+" shin",(x*.052,-.012,.140),(x*.054,.001,.037),.029,.023,.028,shell)
    egg(p+" ankle",(x*.054,.002,.036),(.024,.027,.023),rubber)
    loft(p+" heel and toe shell",[(.009,-.020,.034,.058),(.015,-.021,.039,.062),(.023,-.020,.040,.063),
      (.035,-.012,.037,.057),(.047,.004,.030,.035),(.051,.006,.020,.022)],accent,x*.055)
    loft(p+" sole",[(0,-.022,.030,.053),(.002,-.022,.039,.062),(.008,-.022,.040,.063),
      (.013,-.022,.039,.062),(.016,-.022,.029,.051)],rubber,x*.055)
    egg(p+" foot lamp",(x*.055,-.078,.026),(.011,.004,.004),shell)
    for row,z in enumerate((.353,.331)):
        cx=x*(.043 if row==0 else .038)
        cyl(p+" sonar outer "+str(row),(cx,-.045,z),.0096,.0056,rim,(x*.20,-1,.10))
        cyl(p+" sonar insert "+str(row),(cx+x*.0006,-.050,z+.0004),.0073,.0048,lens,(x*.20,-1,.10))

for z,y,r in [(.525,-.061,.0052),(.464,-.056,.0054)]:
    cyl("Camera bezel",(0,y,z),r,.004,rim)
    cyl("Camera lens",(0,y-.0024,z),r*.67,.0018,lens)
for i in range(3):
    egg("Crown touch segment",(0,-.026+(.018*i),.561+(.003*i)),(.010,.006,.004),accent)
cyl("Chest button surround",(0,-.058,.388),.012,.005,rim)
cyl("Chest button",(0,-.061,.388),.009,.0025,shell)

# Export a slightly simpler interactive mesh before adding the studio.
bpy.ops.object.select_all(action='DESELECT')
for ob in body:
    for mod in ob.modifiers:
        if mod.type=="SUBSURF":
            mod.levels=1
    ob.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(out/"nao-v6-study.glb"),export_format="GLB",
    use_selection=True,export_apply=True,export_yup=True)
raw=out/'nao-v6-study.glb'
(out/'nao-v6-study.glb.gz').write_bytes(gzip.compress(raw.read_bytes(),compresslevel=9,mtime=0))
raw.unlink()

# Low-key metallic-studio poster. No text, grids, brand marks or imported textures.
scene=bpy.context.scene
scene.render.engine="CYCLES"
scene.cycles.samples=48
scene.cycles.use_denoising=False
scene.world.use_nodes=True
scene.world.node_tree.nodes["Background"].inputs[0].default_value=(.11,.12,.12,1)
scene.world.node_tree.nodes["Background"].inputs[1].default_value=.34
scene.view_settings.view_transform="AgX"
scene.view_settings.look="AgX - Medium High Contrast"
floor=mat("Matte charcoal studio floor",(.021,.024,.022),.79)
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.002))
bpy.context.object.data.materials.append(floor)
def target(obj,point):
    obj.rotation_euler=(Vector(point)-obj.location).to_track_quat('-Z','Y').to_euler()
def area(name,where,power,size,color,aim=(0,0,.3)):
    l=bpy.data.lights.new(name,"AREA");l.energy=power;l.shape='DISK';l.size=size;l.color=color
    o=bpy.data.objects.new(name,l);bpy.context.collection.objects.link(o);o.location=where;target(o,aim)
area("Warm key",(-.7,-.89,1.05),64,.70,(1,.88,.76))
area("Neutral soft fill",(.65,-.65,.67),24,.89,(.85,.91,1))
area("Top edge",(.45,.49,.88),61,.42,(.92,.96,1))
area("Floor pool",(-.8,.25,1.4),42,.85,(.91,.97,1),(-.1,.25,0))
bpy.ops.object.camera_add(location=(.82,-1.48,.66))
camera=bpy.context.object;target(camera,(0,.005,.279));camera.data.type="ORTHO";camera.data.ortho_scale=1.18
scene.camera=camera
scene.render.resolution_x=1440;scene.render.resolution_y=900;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='WEBP';scene.render.image_settings.quality=88
scene.render.filepath=str(out/"nao-v6-banner.webp")
bpy.ops.render.render(write_still=True)
subprocess.run(['magick',str(out/'nao-v6-banner.webp'),'-resize','720x450','-strip',
    '-quality','84',str(out/'nao-v6-banner-mobile.webp')],check=True)
