"""Author photo-referenced 3D previews for the FORGE fitting rig.

Usage: python FORGE-Submission/author_fitting_garments.py
Uses the standard library and exports self-contained glTF 2.0 GLB meshes.
"""
import hashlib
import json
import math
import struct
import zlib
from collections import defaultdict
from pathlib import Path

TAU = math.tau
NAVY = (34, 48, 73)
INK = (19, 29, 47)
BLUE = (46, 65, 94)
CYAN = (28, 162, 192)
ICE = (62, 189, 206)
RUBBER = (23, 30, 42)
METAL = (105, 134, 147)
JOINTS = {
    "pelvis": (0, .94, 0), "spine": (0, 1.15, 0), "chest": (0, 1.42, 0),
    "neck": (0, 1.55, 0), "head": (0, 1.69, 0),
}
for side, sign in (("L", 1), ("R", -1)):
    for name, x, y, z in (
        ("shoulder", .17, 1.435, 0), ("elbow", .248, 1.195, 0), ("wrist", .278, .988, .018),
        ("hip", .091, .924, 0), ("knee", .105, .528, .015), ("ankle", .116, .112, .002),
    ):
        JOINTS[f"{name}.{side}"] = (sign * x, y, z)


def mix(a, b, t):
    return tuple(x + (y-x)*t for x, y in zip(a, b))


def tint(color, amount):
    return tuple(max(0, min(255, channel*amount)) for channel in color)


def linear(channel):
    c = channel/255
    return c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4


def clamp(value, low=0, high=1):
    return min(high, max(low, value))


def normalize(vector):
    length = math.hypot(*vector)
    return tuple(v/length for v in vector) if length else (0, 1, 0)


def cross(u, v):
    return (u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0])


def difference(a, b):
    return tuple(x-y for x, y in zip(a, b))


def weave_map():
    """Small, repeating tangent-space normal map for the woven panels."""
    length = 64
    rows = bytearray()
    for y in range(length):
        rows.append(0)
        for x in range(length):
            nx = 13*math.cos(x*TAU/4)*math.sin(y*TAU/8)
            ny = 11*math.cos(y*TAU/4)*math.sin(x*TAU/8)
            rows.extend((round(128+nx), round(128+ny), 254))

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind+data))

    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", length,length,8,2,0,0,0))
            + chunk(b"IDAT", zlib.compress(rows, 9)) + chunk(b"IEND", b""))


MATERIALS = {
    "fabric": (.84, .0),
    "trim": (.58, .08),
    "rubber": (.88, .0),
    "shell": (.37, .18),
    "hardware": (.32, .53),
    "lens": (.24, .28),
}


class Garment:
    def __init__(self):
        self.groups = defaultdict(lambda: ([], [], [], [], [], []))
        self.bones = []

    def geometry(self, rows, columns, vertices, colors, chain, material, name="", closed=True, reverse=False, skip=None):
        key = (material, name)
        points, normals, paint, weights, coords, indices = self.groups[key]
        offset = len(points)
        faces = []
        smooth = [[0., 0., 0.] for _ in vertices]
        for row in range(rows-1):
            for col in range(columns if closed else columns-1):
                if skip and skip(row, col):
                    continue
                a = row*columns+col
                b = row*columns+(col+1)%columns
                for face in ((a,b,a+columns), (b,b+columns,a+columns)):
                    face = face[::-1] if reverse else face
                    p, q, r = (vertices[i] for i in face)
                    normal = cross(difference(q,p), difference(r,p))
                    for i in face:
                        for axis in range(3):
                            smooth[i][axis] += normal[axis]
                    faces.extend(i+offset for i in face)
        for joint in chain:
            if joint not in self.bones:
                self.bones.append(joint)
        for i, point in enumerate(vertices):
            y = point[1]
            upper = next((j for j in range(len(chain)) if JOINTS[chain[j]][1]>=y), len(chain)-1)
            lower = max(upper-1,0)
            low, high = (JOINTS[chain[index]][1] for index in (lower,upper))
            t = clamp((y-low)/(high-low)) if high!=low else 0
            weights.append((self.bones.index(chain[lower]), self.bones.index(chain[upper]), 1-t, t))
            coords.append(((i%columns)/columns*4, (i//columns)/max(1,rows-1)*3))
        points.extend(vertices)
        normals.extend(map(normalize,smooth))
        paint.extend(tuple(linear(channel) for channel in color) for color in colors)
        indices.extend(faces)

    def loft(self, stations, color, chain, material="fabric", columns=40, folds=0, name=""):
        """Fit an elliptical shell to successive cross sections along the body."""
        profile = []
        for start, end in zip(stations, stations[1:]):
            segments = max(2, math.ceil(abs(end[0]-start[0])/.014))
            for step in range(segments):
                profile.append(mix(start, end, step/segments))
        profile.append(stations[-1])
        vertices, colors = [], []
        for y, rx, rz, cx, cz in profile:
            for col in range(columns):
                angle = TAU*col/columns
                f = (math.sin(21*y+3*angle)*.32 + math.sin(87*y+2.8*angle)*.26
                     + math.sin(146*y-4*angle)*.13)
                seam = .28+.72*abs(math.sin(angle))
                drape = clamp(min(rx,rz)/.038)*folds*f*seam
                vertices.append((cx+(rx+drape)*math.sin(angle),y,cz+(rz+drape)*math.cos(angle)))
                colors.append(tint(color(y,angle) if callable(color) else color, 1+folds*8*f))
        self.geometry(len(profile),columns,vertices,colors,chain,material,name)

    def tube(self, path, radius, color, chain, material="trim", name=""):
        vertices = []
        columns = 8
        for index, point in enumerate(path):
            prev, following = path[max(0,index-1)],path[min(len(path)-1,index+1)]
            tangent = normalize(difference(following,prev))
            reference = (1,0,0) if abs(tangent[2])>.83 else (0,0,1)
            up = normalize(cross(tangent,reference))
            across = cross(up,tangent)
            for i in range(columns):
                a = TAU*i/columns
                vertices.append(tuple(value+radius*(p*math.cos(a)+q*math.sin(a))
                                      for value,p,q in zip(point,up,across)))
        self.geometry(len(path),columns,vertices,[color]*len(vertices),chain,material,name,reverse=True)

    def oval(self, center, radius, color, chain, material="shell", name=""):
        cx,cy,cz=center
        x,y,z=radius
        stations=[]
        for ring in range(13):
            a=-math.pi/2+math.pi*ring/12
            stations.append((cy+math.sin(a)*y,x*math.cos(a),z*math.cos(a),cx,cz))
        self.loft(stations,color,chain,material,24,name=name)

    def save(self, path):
        binary=bytearray()
        views,accessors,meshes=[],[],[]
        materials=[]
        def view(data, target=None):
            binary.extend(b"\x00"*(-len(binary)%4))
            info=dict(buffer=0,byteOffset=len(binary),byteLength=len(data))
            if target:
                info["target"]=target
            views.append(info)
            binary.extend(data)
            return len(views)-1

        def accessor(values, code, component, dim, target=None, **extra):
            values=list(values)
            payload=struct.pack("<"+code*len(values),*values)
            accessors.append(dict(bufferView=view(payload,target),componentType=component,count=len(values)//dim,
                                  type={1:"SCALAR",2:"VEC2",3:"VEC3",4:"VEC4",16:"MAT4"}[dim],**extra))
            return len(accessors)-1

        def flatten(values):
            return (value for row in values for value in row)

        normal=view(weave_map())
        for (material, label),(points,normals,colors,weights,coords,faces) in self.groups.items():
            rough,metal=MATERIALS[material]
            descriptor=dict(name=material,pbrMetallicRoughness=dict(roughnessFactor=rough,metallicFactor=metal))
            if material=="fabric":
                descriptor["normalTexture"]=dict(index=0,scale=.34)
            if material=="lens":
                descriptor["extensions"]={"KHR_materials_clearcoat": {"clearcoatFactor": .78, "clearcoatRoughnessFactor": .18}}
            materials.append(descriptor)
            bounds=dict(min=[min(axis) for axis in zip(*points)],max=[max(axis) for axis in zip(*points)])
            index_code,index_type=("H",5123) if len(points)<65536 else ("I",5125)
            attrs=dict(
                POSITION=accessor(flatten(points),"f",5126,3,34962,**bounds),
                NORMAL=accessor(flatten(normals),"f",5126,3,34962),
                COLOR_0=accessor(flatten((*[round(channel*255) for channel in row],255) for row in colors),
                                 "B",5121,4,34962,normalized=True),
                TEXCOORD_0=accessor(flatten(coords),"f",5126,2,34962),
                JOINTS_0=accessor(flatten((j,k,0,0) for j,k,_,_ in weights),"B",5121,4,34962),
                WEIGHTS_0=accessor(flatten((a,b,0,0) for _,_,a,b in weights),"f",5126,4,34962),
            )
            meshes.append(dict(name=label or material,primitives=[dict(attributes=attrs,
                               material=len(materials)-1,indices=accessor(faces,index_code,index_type,1,34963))]))
        bind=[]
        for joint in self.bones:
            x,y,z=JOINTS[joint]
            bind.extend((1,0,0,0,0,1,0,0,0,0,1,0,-x,-y,-z,1))
        inverse=accessor(bind,"f",5126,16)
        nodes=[dict(name=joint,translation=JOINTS[joint],extras=dict(forgeJoint=joint)) for joint in self.bones]
        nodes.extend(dict(name=mesh["name"],mesh=i,skin=0) for i,mesh in enumerate(meshes))
        gltf=dict(asset=dict(version="2.0",generator="FORGE Garment Workshop"),scene=0,
                  scenes=[dict(nodes=list(range(len(nodes))))],nodes=nodes,meshes=meshes,materials=materials,
                  accessors=accessors,bufferViews=views,buffers=[dict(byteLength=len(binary))],
                  skins=[dict(joints=list(range(len(self.bones))),inverseBindMatrices=inverse)],
                  samplers=[dict(wrapS=10497,wrapT=10497)],textures=[dict(sampler=0,source=0)],
                  images=[dict(bufferView=normal,mimeType="image/png")],
                  extensionsUsed=["KHR_materials_clearcoat"])
        description=json.dumps(gltf,separators=(",",":")).encode()
        description+=b" "*(-len(description)%4)
        binary.extend(b"\x00"*(-len(binary)%4))
        path.write_bytes(struct.pack("<4sII",b"glTF",2,28+len(description)+len(binary)) +
                         struct.pack("<I4s",len(description),b"JSON")+description +
                         struct.pack("<I4s",len(binary),b"BIN\x00")+binary)


def jacket(style):
    gear=Garment()
    trunk=["pelvis","spine","chest","neck"]
    navy = INK if style==97 else NAVY
    base = CYAN if style==96 else navy

    def shell_color(y,a):
        x,z=math.sin(a),math.cos(a)
        if style==96 and y>1.365+.09*(1-abs(x)):
            return NAVY
        if style==95 and .72<abs(x)<.91 and y<1.31:
            return tint(CYAN,.77)
        if y<.972 or z<-.9 and y>1.43:
            return tint(base,.82)
        return base

    body=[
        (.927,.155,.099,0,.008),(.939,.171,.110,0,.007),(.962,.178,.12,0,.006),
        (1.012,.18,.123,0,.007),(1.094,.162,.119,0,.004),(1.176,.158,.12,0,.004),
        (1.25,.18,.131,0,.004),(1.335,.196,.134,0,.003),(1.398,.203,.121,0,0),
        (1.449,.191,.102,0,-.003),(1.486,.147,.077,0,-.004),(1.512,.077,.055,0,-.004),
    ]
    if style==97:
        body[0]=(.913,.17,.107,0,.008)
    gear.loft(body,shell_color,trunk,folds=.010)
    gear.loft([(.931,.165,.108,0,.007),(.95,.176,.117,0,.007)],tint(base,.74),trunk,"trim")
    gear.loft([(1.478,.076,.062,0,-.006),(1.506,.077,.065,0,-.008),
               (1.544,.068,.06,0,-.006),(1.557,.063,.057,0,-.006)],base,trunk,folds=.003)
    gear.loft([(1.55,.064,.057,0,-.006),(1.561,.062,.056,0,-.006)],
              (ICE if style!=95 else BLUE),trunk,"trim")
    # Folded hood volume across the back of the collar and its edge binding.
    gear.oval((0,1.495,-.059),(.105,.061,.063),tint(base,.86),["chest","neck"],"fabric")
    gear.tube([(.098*math.sin(a),1.487+.032*math.cos(a),-.069-.021*math.cos(a))
               for a in (i*math.pi/12-math.pi/2 for i in range(13))],.0028,
              tint(base,.58),["chest","neck"])
    # The zipper follows the fabric shell and the collar rather than crossing through them.
    zippers=[(y,rz+cz+.004) for y,_,rz,_,cz in body if y>=.939]+[(1.533,.058),(1.55,.058)]
    lines=[(0,y,z) for y,z in zippers]
    gear.tube(lines,.0043,tint(base,.47),trunk)
    gear.tube([(0,y,z+.003) for y,z in zippers],.00165,CYAN if style==95 else RUBBER,trunk)
    gear.oval((.002,1.48,.096),(.006,.016,.004),METAL,["chest"],"hardware")
    for side,sign in (("L",1),("R",-1)):
        chain=[f"wrist.{side}",f"elbow.{side}",f"shoulder.{side}"]
        def sleeve_color(y,a):
            if y<1.026 or style==96 and y>1.33:
                return INK
            if style==95 and 1.10<y<1.32 and math.sin(a)*sign<-.23:
                return CYAN
            if style==96 and y<1.181 and math.cos(a)>.2:
                return BLUE
            return base
        profile=[
            (.979,.034,.033,.277,.019),(1.003,.044,.042,.276,.017),
            (1.054,.045,.042,.27,.014),(1.113,.052,.048,.263,.01),
            (1.175,.055,.048,.252,.007),(1.219,.052,.047,.245,.002),
            (1.274,.059,.055,.224,0),(1.331,.066,.066,.204,-.002),
            (1.393,.064,.065,.18,-.002),(1.429,.055,.055,.17,-.002),
            (1.461,.038,.047,.144,-.002),(1.475,.017,.033,.125,-.002),(1.48,0,0,.118,0),
        ]
        gear.loft([(y,rx,rz,sign*x,z) for y,rx,rz,x,z in profile],sleeve_color,chain,folds=.008)
        gear.loft([(.978,.035,.033,sign*.277,.018),(.999,.044,.043,sign*.277,.019),
                   (1.012,.041,.039,sign*.275,.017)],INK,chain,"trim")
        gear.tube([(sign*.309,1.038,.014),(sign*.312,1.025,.034),(sign*.294,1.02,.049)],
                  .0025,BLUE,chain)
        gear.tube([(sign*.087,1.135,.105),(sign*.106,1.089,.107),(sign*.121,1.042,.105)],
                  .004,CYAN if style==95 else INK,trunk)
        # Shoulder seam follows the actual sleeve cap rather than a flat decal.
        gear.tube([(sign*.127,1.47,.043),(sign*.155,1.446,.064),(sign*.183,1.401,.069),
                   (sign*.207,1.36,.057)],.0017,tint(base,.58),["spine","chest"])
    if style==97:
        for points in (
            [(-.15,1.232,.077),(-.081,1.257,.122),(-.048,1.266,.132)],
            [(.014,1.286,.143),(.086,1.309,.129),(.159,1.332,.096)],
        ):
            gear.tube(points,.008,CYAN,trunk)
    else:
        gear.tube([(.091,1.367,.125),(.092,1.305,.123),(.091,1.26,.119)],
                  .0038,INK if style==96 else ICE,trunk)
    return gear


def pants(style):
    gear=Garment()
    base=CYAN if style==99 else NAVY
    height_rows=[
        (.133,.075,.077,.119,.002),(.154,.08,.086,.119,.002),(.204,.078,.088,.118,.006),
        (.27,.077,.086,.115,.010),(.33,.078,.082,.114,.012),(.409,.070,.073,.111,.011),
        (.481,.066,.079,.108,.018),(.553,.068,.084,.105,.023),
        (.621,.076,.083,.102,.017),(.710,.086,.091,.099,.01),
        (.773,.092,.098,.094,.005),(.829,.096,.106,.092,.003),
        (.887,.165,.115,0,.002),(.961,.169,.118,0,.005),(1.008,.155,.11,0,.003),
    ]
    columns=48
    for side,sign in (("L",1),("R",-1)):
        chain=[f"ankle.{side}",f"knee.{side}",f"hip.{side}","pelvis"]
        rows=[]
        for a,b in zip(height_rows,height_rows[1:]):
            for i in range(4):
                rows.append(mix(a,b,i/4))
        rows.append(height_rows[-1])
        verts,colors=[],[]
        for y,rx,rz,cx,cz in rows:
            for i in range(columns):
                a=TAU*i/columns
                fold=(math.sin(58*y+2.8*a)+.48*math.sin(127*y-3*a))*.0028
                if y>=.887:
                    x=rx*max(0,math.sin(a))
                elif y>.829:
                    t=(y-.829)/(.887-.829)
                    x=(.092+(.096+fold)*math.sin(a))*(1-t)+.165*max(0,math.sin(a))*t
                else:
                    x=cx+(rx+fold)*math.sin(a)
                verts.append((sign*x,y,cz+(rz+fold)*math.cos(a)))
                knee=y>.465 and y<.605 and math.cos(a)>-.30
                patch=knee and style==99 or y<.206 and style==99 and math.cos(a)>.4
                colors.append(tint(INK if patch else base,(.84 if y<.166 else .97)+fold*22))
        gear.geometry(len(rows),columns,verts,colors,chain,"fabric",reverse=sign<0,
                      skip=lambda row,col: rows[row][0]>=.887 and col>=columns//2)
        zipper=[(sign*.13,.956,.087),(sign*.139,.91,.077),(sign*.151,.861,.063)]
        if style==100:
            zipper=[(sign*.07,.687,.103),(sign*.13,.708,.1),(sign*.163,.724,.072)]
        if side=="L" or style!=100:
            gear.tube(zipper,.0038,CYAN if style!=99 else NAVY,chain)
        gear.tube([(sign*.154,.261,.061),(sign*.161,.30,.062),(sign*.163,.353,.056),
                   (sign*.163,.407,.053),(sign*.153,.46,.061)],.0018,tint(base,.63),chain)
    gear.loft([(.973,.165,.113,0,.004),(1.014,.158,.111,0,.004)],
              tint(base,.78),["hip.L","pelvis"],"trim")
    gear.tube([(0,1.01,.117),(0,.977,.127),(0,.933,.124),(0,.891,.118)],.0023,
              tint(base,.52),["hip.L","pelvis"])
    return gear


def goggles_lens(gear, style, visor=False):
    head=["head"]
    width=.103 if visor else .098
    low=1.64 if visor else 1.651
    high=1.727 if visor else 1.724
    colors={
        83: ((21,66,95),(71,196,236)),84: ((20,68,119),(39,182,229)),
        85: ((26,34,52),(121,140,151)),86: ((29,73,97),(117,186,207)),
        87: ((76,34,137),(30,198,238)),
    }
    dark,bright=colors[style]

    def point(u,v):
        inset=abs(u)**5
        notch=math.exp(-(u/.16)**2)*(.012 if visor else .018)
        y0=low+notch+inset*.014
        y1=high-inset*.015
        return (u*width,y0+(y1-y0)*v,.114-.067*u*u+.009*math.sin(v*math.pi))

    rows,cols=15,49
    vertices,paint=[],[]
    parts="integrated-visor" if visor else "goggles-lens"
    for i in range(rows):
        for j in range(cols):
            u=j/(cols-1)*2-1
            v=i/(rows-1)
            vertices.append(point(u,v))
            shine=clamp(.32+math.cos(u*1.48)*.42+(v-.45)*.26
                        +math.exp(-((v-.76-.04*u)/.19)**2)*.22)
            paint.append(mix(dark,bright,shine))
    gear.geometry(rows,cols,vertices,paint,head,"lens",parts,closed=False)
    rim=[point(i/24*2-1,0) for i in range(25)]+[point(1,i/6) for i in range(1,7)]
    rim += [point(1-i/24*2,1) for i in range(1,25)]+[point(-1,1-i/6) for i in range(1,7)]
    gear.tube(rim,.0047,INK,head,"rubber",parts)
    if style in (85,86):
        gear.tube([point(i/24*2-1,0) for i in range(25)],.0027,CYAN,head,"trim",parts)


def helmet(style):
    gear=Garment()
    head=["head"]
    outer=BLUE if style in (81,82) else NAVY
    rows,columns=24,64
    verts,colors=[],[]

    def shell(t,a):
        z=math.cos(a)
        rim=1.647+.054*max(0,z)-.028*max(0,-z)
        return (.104*math.sin(t)*math.sin(a),1.817-(1-math.cos(t))*(1.817-rim),
                -.003+.112*math.sin(t)*z)

    for i in range(rows):
        t=(1-i/(rows-1))*math.pi/2
        for j in range(columns):
            a=j*TAU/columns
            verts.append(shell(t,a))
            vent=i in (11,12,13) and (j in (4,5,11,12,52,53,59,60))
            band=i in (1,2) and (style==81 or abs(math.sin(a))>.7)
            colors.append(INK if vent else CYAN if band else outer)
    gear.geometry(rows,columns,verts,colors,head,"shell")
    gear.tube([shell(math.pi/2,i*TAU/64) for i in range(65)],.0038,RUBBER,head,"rubber")
    for sign in (-1,1):
        gear.oval((sign*.076,1.638,-.014),(.022,.043,.048),INK,head,"rubber")
        gear.tube([(sign*.096,1.659,-.05),(sign*.095,1.631,-.028),(sign*.089,1.616,-.002)],
                  .004,CYAN,head)
        gear.tube([(sign*.068,1.641,.026),(sign*.057,1.596,.056),(sign*.021,1.573,.061),(0,1.578,.065)],
                  .007,RUBBER,head,"rubber")
    gear.oval((-.025,1.578,.067),(.014,.009,.005),BLUE,head,"trim")
    if style==83:
        goggles_lens(gear,83,visor=True)
    return gear


def goggles(style):
    gear=Garment()
    head=["head"]
    goggles_lens(gear,style)
    for dy in (-.008,.008):
        gear.tube([(.106*math.sin(a),1.689+dy,.003+.110*math.cos(a))
                   for a in (math.pi*.39+i*math.pi*1.22/40 for i in range(41))],.010,INK,head,"fabric")
    for sign in (-1,1):
        gear.tube([(sign*.098,1.673,.047),(sign*.101,1.689,.051),(sign*.1,1.703,.045)],
                  .005,CYAN,head,"trim")
    return gear


def gloves(style):
    gear=Garment()
    for side,sign in (("L",1),("R",-1)):
        chain=[f"wrist.{side}"]
        gear.loft([(.899,.022,.018,sign*.289,.027),(.923,.031,.026,sign*.287,.026),
                   (.954,.029,.03,sign*.282,.022),(.979,.033,.031,sign*.279,.018),
                   (1.004,.045,.039,sign*.28,.015),(1.023,.043,.037,sign*.28,.014)],
                  lambda y,a: CYAN if .943<y<.955 and math.cos(a)>.08 else NAVY,chain,folds=.003)
        for i in range(4):
            x=sign*(.267+i*.016)
            length=[.030,.041,.045,.033][i]
            gear.oval((x,.908-length/2,.031-i*.001),(.009,length*.62,.011),INK,chain,"fabric")
            gear.tube([(x,.916,.041),(x,.9,.043),(x,.907-length*.67,.04)],
                      .0022,CYAN,chain)
        gear.oval((sign*.25,.933,.029),(.014,.031,.015),INK,chain,"fabric")
        gear.loft([(.968,.032,.031,sign*.281,.02),(.982,.036,.034,sign*.279,.018)],RUBBER,chain,"trim")
        if style==105:
            gear.oval((sign*.274,1.005,.055),(.014,.012,.004),INK,chain,"trim")
            for offset in (-.005,0,.005):
                gear.tube([(sign*.281,1.004+offset,.059),(sign*.268,1.004+offset,.059)],
                          .0015,(238,117,39),chain)
    return gear


def boots(style):
    gear=Garment()
    buckles=style in (65,67,69,71)
    accent=ICE if style in (66,68,70) else CYAN
    top={65:.277,66:.30,67:.31,68:.324,69:.262,70:.275,71:.295}[style]
    for side,sign in (("L",1),("R",-1)):
        chain=[f"ankle.{side}"]
        x=sign*.123
        gear.loft([(.005,.056,.13,x,.084),(.021,.066,.147,x,.082),(.032,.067,.148,x,.082),
                   (.041,.063,.142,x,.080)],accent,chain,"rubber")
        gear.loft([(.031,.062,.139,x,.079),(.048,.065,.141,x,.078),(.069,.064,.136,x,.075),
                   (.087,.061,.12,x,.066),(.104,.057,.093,x,.049),(.131,.056,.074,x,.027),
                   (.159,.059,.069,x,.019),(.191,.061,.064,x,.016),
                   (top-.035,.063,.061,x,.008),(top,.061,.06,x,.007)],NAVY,chain,
                  "shell" if buckles else "fabric",folds=.003)
        gear.loft([(top-.009,.066,.066,x,.008),(top+.002,.064,.063,x,.008)],
                  accent,chain,"trim")
        gear.loft([(.046,.063,.139,x,.078),(.062,.065,.134,x,.078)],RUBBER,chain,"rubber")
        if buckles:
            for y,z in ((.113,.137),(.168,.092),(.222,.079),(.262,.074))[:3 if style==69 else 4]:
                gear.tube([(x-.05,y,z-.028),(x,y+.005,z),(x+.05,y,z-.028)],.009,INK,chain)
                gear.oval((x+sign*.022,y+.008,z),(.019,.009,.009),accent,chain,"hardware")
        else:
            for i in range(6):
                y=.133+i*.027
                z=.097-.022*(i/5)
                gear.tube([(x-.031,y,z),(x,y+.013,z+.007),(x+.031,y+.024,z-.005)],.0029,accent,chain)
                gear.tube([(x+.031,y,z),(x,y+.013,z+.008),(x-.031,y+.024,z-.005)],.0029,METAL,chain)
        for sign_edge in (-1,1):
            gear.tube([(x+sign_edge*.062,.054,.133),(x+sign_edge*.058,.077,.151),
                       (x+sign_edge*.054,.123,.084),(x+sign_edge*.062,.179,.041)],
                      .0036,accent,chain,"trim")
    return gear


CATALOG = [
    (65,"comfort-ski-boots-70","boots"),(66,"comfort-ski-boots-80","boots"),
    (67,"performance-ski-boots-90","boots"),(68,"race-ski-boots-110","boots"),
    (69,"junior-ski-boots","boots"),(70,"snowboard-boots-basic","boots"),(71,"snowboard-boots-pro","boots"),
    (80,"snow-helmet-basic","helmets"),(81,"snow-helmet-pro","helmets"),
    (82,"junior-snow-helmet","helmets"),(83,"helmet-with-visor","helmets"),
    (84,"ski-goggles-clear","goggles"),(85,"ski-goggles-smoke","goggles"),
    (86,"anti-fog-goggles-pro","goggles"),(87,"uv-protection-goggles","goggles"),
    (95,"waterproof-ski-jacket","jackets"),(96,"premium-ski-jacket","jackets"),(97,"snowboard-jacket","jackets"),
    (98,"ski-pants-basic","pants"),(99,"ski-pants-pro","pants"),(100,"snowboard-pants","pants"),
    (104,"waterproof-gloves","gloves"),(105,"heated-ski-gloves","gloves"),
]
AUTHORS={"jackets":jacket,"pants":pants,"helmets":helmet,"goggles":goggles,"gloves":gloves,"boots":boots}
HIDE={"jackets":["torso","arms"],"pants":["legs"],"gloves":["hands"],"boots":["feet"]}


def main():
    root=Path(__file__).resolve().parents[1]
    folder=root/"src/Presentation/Nop.Web/wwwroot/forge-outfit/garments"
    folder.mkdir(parents=True,exist_ok=True)
    products={}
    for product_id,slug,slot in CATALOG:
        filename=slug+".glb"
        path=folder/filename
        AUTHORS[slot](product_id).save(path)
        revision=hashlib.sha256(path.read_bytes()).hexdigest()[:12]
        products[str(product_id)]=[dict(slot=slot,slug=slug,file=filename,
                                       revision=revision,preview="photo-reference",hide=HIDE.get(slot,[]))]
    (folder/"catalog.json").write_text(json.dumps({"rig":"forge-ski-a1","products":products},indent=2)+"\n",
                                       encoding="utf-8")
    print(f"Exported {len(products)} fitted assets.")


if __name__=="__main__":
    main()
