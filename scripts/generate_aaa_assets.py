#!/usr/bin/env python3
"""Original stylized proxy assets and 4K procedural PBR maps for THIEN-MENH.
These are blockout prototypes, not claims of finished AAA sculpt/mocap."""
import argparse,json,math
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw,ImageOps
import trimesh
from trimesh.visual.material import PBRMaterial

COL={'jade':(28,104,92),'night':(12,31,48),'gold':(190,145,65),'silver':(176,197,211),'skin':(184,132,101),'obsidian':(30,31,43),'red':(125,31,48),'moss':(62,100,59),'bark':(82,55,37),'stone':(91,105,112),'violet':(88,65,130),'ice':(91,180,192),'bronze':(111,82,49),'bone':(205,190,157)}
def mat(name,c,metal=0,rough=.72):
 return PBRMaterial(name=name,baseColorFactor=[v/255 for v in c]+[1],metallicFactor=metal,roughnessFactor=rough)
def put(sc,n,m,c,metal=0):
 m.visual=trimesh.visual.TextureVisuals(material=mat(n,c,metal));sc.add_geometry(m,geom_name=n,node_name=n)
def ball(sc,n,p,s,c,sub=2):
 m=trimesh.creation.icosphere(subdivisions=sub);m.apply_scale(s);m.apply_translation(p);put(sc,n,m,c)
def cube(sc,n,p,s,c,metal=0):
 m=trimesh.creation.box(extents=s);m.apply_translation(p);put(sc,n,m,c,metal)
def rod(sc,n,a,b,r,c,sections=14):
 a=np.array(a,float);b=np.array(b,float);v=b-a;m=trimesh.creation.cylinder(radius=r,height=max(np.linalg.norm(v),.001),sections=sections);m.apply_transform(trimesh.geometry.align_vectors([0,0,1],v));m.apply_translation((a+b)/2);put(sc,n,m,c)
def point(sc,n,a,b,r,c):
 a=np.array(a,float);b=np.array(b,float);v=b-a;m=trimesh.creation.cone(radius=r,height=max(np.linalg.norm(v),.001),sections=12);m.apply_transform(trimesh.geometry.align_vectors([0,0,1],v));m.apply_translation((a+b)/2);put(sc,n,m,c)
def taper(sc,n,y0,y1,r0,r1,c):
 v=[];f=[];N=28
 for y,r in [(y0,r0),(y1,r1)]:
  for i in range(N):
   a=math.tau*i/N;v.append([r*math.cos(a),y,r*math.sin(a)])
 for i in range(N):
  j=(i+1)%N;f.extend([[i,j,N+j],[i,N+j,N+i]])
 for i in range(1,N-1):
  f.append([0,i+1,i]);f.append([N,N+i,N+i+1])
 put(sc,n,trimesh.Trimesh(vertices=v,faces=f),c)
def tri(sc,n,p,c):
 m=trimesh.Trimesh(vertices=np.array(p,float),faces=[[0,1,2]],process=False);put(sc,n,m,c)
def chain(sc,n,pts,r,c):
 for i in range(len(pts)-1):rod(sc,n+str(i),pts[i],pts[i+1],r,c)
def hero(female=False):
 n='nguyet_ly' if female else 'thien_menh'
 sc=trimesh.Scene()
 robe=(47,54,82) if female else COL['night']
 trim=COL['silver'] if female else COL['jade']
 hair=(23,31,48) if female else (16,19,27)
 taper(sc,n+'_robe',.25,1.62,.54,.29,robe)
 taper(sc,n+'_inner',.3,1.5,.32,.2,trim)
 ball(sc,n+'_torso',(0,1.9,0),(.38,.55,.26),robe)
 cube(sc,n+'_belt',(0,1.48,0),(.72,.11,.34),COL['gold'],.5)
 ball(sc,n+'_head',(0,2.66,0),(.25,.34,.23),COL['skin'])
 ball(sc,n+'_hair',(0,2.93,-.02),(.28,.18,.25),hair)
 for side in [-1,1]:
  ball(sc,n+'_eye'+str(side),(side*.09,2.7,.2),(.034,.024,.018),COL['gold'],1)
  ball(sc,n+'_shoulder'+str(side),(side*.42,2.18,0),(.22,.17,.25),COL['gold'],1)
  rod(sc,n+'_arm'+str(side),(side*.42,2.1,0),(side*.6,1.35,.02),.105,robe)
  ball(sc,n+'_hand'+str(side),(side*.61,1.27,.04),(.08,.09,.07),COL['skin'],1)
  rod(sc,n+'_leg'+str(side),(side*.17,.72,0),(side*.17,.16,.04),.105,robe)
  cube(sc,n+'_boot'+str(side),(side*.17,.09,.1),(.22,.16,.34),COL['bronze'],.3)
  ball(sc,n+'_iris_'+str(side),(side*.09,2.70,.219),(.015,.013,.009),COL['violet'] if female else COL['jade'],1)
  rod(sc,n+'_brow_'+str(side),(side*.09,2.79,.205),(side*.025,2.81,.22),.025,hair,8)
  ball(sc,n+'_pauldron_'+str(side),(side*.42,2.22,.015),(.25,.16,.29),COL['silver'] if female else COL['gold'],2)
  rod(sc,n+'_bracer_'+str(side),(side*.49,1.85,.06),(side*.60,1.48,.08),.115,COL['silver'] if female else COL['bronze'],16)
  ball(sc,n+'_knee_guard_'+str(side),(side*.17,.69,.14),(.16,.13,.12),COL['gold'],1)
 for i in range(6 if not female else 5):
  rod(sc,n+'_hairlock'+str(i),(-.12+i*.045,2.96,-.12),(-.14+i*.055,1.9,-.26),.03,hair,10)
 if female:
  for side in [-1,1]:
   rod(sc,n+'_ribbon'+str(side),(side*.4,2.0,-.1),(side*.68,1.1,-.28),.018,COL['gold'],8)
 else:
  cube(sc,n+'_back_sheath',(0,1.95,-.38),(.18,.8,.13),COL['bronze'],.5)
 taper(sc,n+'_outer_skirt',.17,1.42,.71,.39,robe)
 taper(sc,n+'_inner_skirt',.22,1.36,.58,.31,trim)
 ball(sc,n+'_nose',(0,2.64,.225),(.035,.065,.035),COL['skin'],1)
 rod(sc,n+'_mouth',(-.045,2.53,.218),(.045,2.53,.218),.012,COL['red'],8)
 cube(sc,n+'_chest_clasp',(0,1.88,.285),(.16,.2,.045),COL['gold'],.65)
 ball(sc,n+'_waist_jade',(0,1.47,.205),(.09,.1,.06),COL['ice'],2)
 for i in range(5):
  rod(sc,n+'_robe_fold_'+str(i),(-.31+i*.155,.36,.2),(-.21+i*.105,1.38,.2),.012,COL['silver'] if female else COL['jade'],8)
 for side in [-1,1]:
  rod(sc,n+'_hair_ribbon_'+str(side),(side*.12,2.99,-.06),(side*.27,2.62,-.18),.018,COL['gold'],8)
 return sc

def sword(n,blade,guard,grip):
 sc=trimesh.Scene();cube(sc,n+'_blade',(0,1.04,0),(.1,1.55,.035),blade,.65);point(sc,n+'_tip',(0,1.82,0),(0,2.02,0),.07,blade);cube(sc,n+'_guard',(0,.25,0),(.43,.07,.12),guard,.7);rod(sc,n+'_grip',(0,.2,0),(0,-.28,0),.055,grip);ball(sc,n+'_pommel',(0,-.34,0),(.09,.09,.09),guard,1);return sc
def wolf(alpha=False):
 n='lang_vuong' if alpha else 'huyen_lang';fur=COL['obsidian'] if alpha else (49,57,65);glow=COL['red'] if alpha else COL['ice'];sc=trimesh.Scene()
 ball(sc,n+'_body',(0,1,0),(.48,.45,.95),fur);ball(sc,n+'_chest',(0,1.15,.62),(.42,.4,.38),COL['night']);ball(sc,n+'_head',(0,1.55,.82),(.32,.3,.35),fur);point(sc,n+'_snout',(0,1.48,1.03),(0,1.39,1.36),.19,COL['stone'])
 for side in [-1,1]:
  point(sc,n+'_ear'+str(side),(side*.19,1.72,.76),(side*.29,2.18,.73),.13,fur);ball(sc,n+'_eye'+str(side),(side*.17,1.59,1.1),(.055,.05,.035),glow,1)
  rod(sc,n+'_front'+str(side),(side*.3,.95,.52),(side*.32,.18,.72),.12,fur);rod(sc,n+'_rear'+str(side),(side*.31,.94,-.52),(side*.32,.18,-.7),.15,fur)
 chain(sc,n+'_tail',[(0,1.1,-.82),(0,1.35,-1.18),(.08,1.55,-1.5),(.15,1.72,-1.74)],.11,fur)
 for side in [-1,1]:
  point(sc,n+'_fang_'+str(side),(side*.12,1.43,1.16),(side*.12,1.28,1.29),.045,COL['bone'])
  for toe in range(3):
   point(sc,n+'_claw_'+str(side)+'_'+str(toe),(side*.32+(toe-1)*.06,.18,.75),(side*.32+(toe-1)*.06,.08,.88),.035,COL['bone'])
 for i in range(9):
  x=(i-4)*.095
  point(sc,n+'_mane_spine_'+str(i),(x,1.55,-.25),(x*1.1,1.92,-.46),.065,COL['gold'] if alpha else COL['stone'])
 if alpha:
  for side in [-1,1]:point(sc,n+'_crown'+str(side),(side*.17,1.72,.6),(side*.32,2.22,.48),.1,COL['gold'])
  ball(sc,n+'_mane',(0,1.35,.3),(.5,.48,.5),COL['red'])
 return sc
def moclin():
 sc=trimesh.Scene();n='moc_linh';rod(sc,n+'_trunk',(0,.2,0),(0,2.2,0),.28,COL['bark']);ball(sc,n+'_core',(0,1.45,.12),(.22,.26,.17),COL['gold'])
 for i,s in enumerate([-1,1]):
  chain(sc,n+'_arm'+str(i),[(0,1.65,0),(s*.42,1.82,.02),(s*.72,2.12,0)],.13,COL['bark']);point(sc,n+'_branch'+str(i),(s*.55,2.02,0),(s*.82,2.5,.02),.13,COL['moss']);chain(sc,n+'_root'+str(i),[(0,.35,0),(s*.35,.18,.1),(s*.72,.06,.32)],.12,COL['bark'])
 for i in range(4):point(sc,n+'_crown'+str(i),((i-1.5)*.13,2.1,0),((i-1.5)*.24,2.65+(i%2)*.18,0),.09,COL['moss'])
 # Bark armour, hanging vines and seed-pod glow details.
 for side in [-1,1]:
  ball(sc,n+'_shoulder_bark_'+str(side),(side*.36,1.83,.015),(.2,.26,.22),COL['stone'],2)
  for i in range(3):
   point(sc,n+'_vine_'+str(side)+'_'+str(i),(side*(.28+i*.09),1.55-i*.18,.08),(side*(.5+i*.12),1.18-i*.17,.12),.028,COL['moss'])
 for i in range(5):
  ball(sc,n+'_rune_'+str(i),((i-2)*.085,1.5,.255),(.035,.05,.025),COL['gold'],1)
 ball(sc,n+'_heart_glow',(0,1.45,.31),(.11,.14,.04),COL['ice'],1)
 return sc
def turtle():
 sc=trimesh.Scene();n='thiet_giap_quy';ball(sc,n+'_body',(0,.55,0),(.72,.42,.9),COL['moss']);ball(sc,n+'_shell',(0,1,0),(.82,.57,.88),COL['bronze']);ball(sc,n+'_shellcore',(0,1.13,0),(.63,.4,.68),COL['stone']);ball(sc,n+'_head',(0,.72,.9),(.32,.25,.4),COL['stone'])
 for i in range(8):
  a=i*math.tau/8;cube(sc,n+'_plate'+str(i),(math.cos(a)*.55,1.16,math.sin(a)*.55),(.26,.22,.34),COL['gold'],.4)
 for side in [-1,1]:
  rod(sc,n+'_leg'+str(side),(side*.52,.55,.47),(side*.63,.12,.54),.2,COL['moss'])
  point(sc,n+'_front_claw_'+str(side),(side*.63,.16,.54),(side*.66,.06,.7),.07,COL['bone'])
  point(sc,n+'_shell_spur_'+str(side),(side*.56,1.22,-.35),(side*.77,1.48,-.48),.12,COL['bronze'])
 for i in range(6):
  a=math.tau*i/6
  rod(sc,n+'_shell_seam_'+str(i),(math.cos(a)*.18,1.45,math.sin(a)*.18),(math.cos(a)*.72,1.15,math.sin(a)*.72),.025,COL['stone'],8)
 ball(sc,n+'_forehead_mark',(0,.83,1.25),(.095,.075,.035),COL['gold'],1)
 return sc
def fox():
 sc=trimesh.Scene();n='u_minh_ho';ball(sc,n+'_body',(0,1,0),(.34,.36,.78),COL['obsidian']);ball(sc,n+'_head',(0,1.43,.66),(.27,.25,.28),COL['obsidian'])
 for side in [-1,1]:point(sc,n+'_ear'+str(side),(side*.14,1.57,.62),(side*.23,1.96,.58),.09,COL['violet'])
 for i in range(7):
  x=(i-3)*.15;pts=[(x*.3,1,-.55),(x*.65,1.38,-1.05),(x,1.75+(i%2)*.13,-1.55)];chain(sc,n+'_tail'+str(i),pts,.055,COL['violet'] if i%2 else COL['ice']);ball(sc,n+'_flame'+str(i),pts[-1],(.09,.13,.09),COL['ice'],1)
 for side in [-1,1]:
  ball(sc,n+'_eye_'+str(side),(side*.17,1.47,.88),(.045,.04,.025),COL['red'],1)
  point(sc,n+'_whisker_'+str(side),(side*.22,1.34,.83),(side*.48,1.4,.92),.018,COL['silver'])
  rod(sc,n+'_front_paw_'+str(side),(side*.22,.78,.32),(side*.25,.25,.55),.085,COL['obsidian'])
 ball(sc,n+'_chest_jade',(0,1.05,.48),(.18,.22,.15),COL['ice'],1)
 return sc
def snake():
 sc=trimesh.Scene();n='phi_thien_xa';pts=[]
 for i in range(18):
  t=i/17;pts.append((math.sin(t*math.pi*3)*.48,1+math.sin(t*math.pi*2)*.35,t*3-1.5));ball(sc,n+'_seg'+str(i),pts[-1],(.17*(1-i/25),.16*(1-i/25),.19),COL['jade'],1)
 ball(sc,n+'_head',pts[0],(.26,.23,.3),COL['bone'])
 for side in [-1,1]:
  point(sc,n+'_horn'+str(side),(side*.15,1.2,-1.48),(side*.28,1.56,-1.4),.08,COL['gold'])
  tri(sc,n+'_fin'+str(side),[(side*.12,1.2,-.45),(side*.78,1.7,-.15),(side*.2,.8,0)],COL['silver'])
  point(sc,n+'_whisker_'+str(side),(side*.12,1.05,-1.55),(side*.42,1.0,-1.84),.025,COL['bone'])
 for i in range(15):
  t=i/14;p=pts[min(len(pts)-1,round(t*(len(pts)-1)))]
  ball(sc,n+'_belly_scale_'+str(i),(p[0],p[1]-.12,p[2]),(.11,.05,.12),COL['silver'],1)
 for i in range(10):
  t=i/9;p=pts[min(len(pts)-1,round(t*(len(pts)-1)))]
  point(sc,n+'_dorsal_scale_'+str(i),(p[0],p[1]+.12,p[2]),(p[0],p[1]+.24,p[2]-.04),.045,COL['jade'])
 return sc
def dragon():
 sc=trimesh.Scene();n='cuu_u_ma_long';body=[]
 for i in range(18):
  t=i/17;p=(math.sin(t*math.pi*2)*.65,1.35+math.sin(t*math.pi*3)*.30,t*5-2.4);body.append(p);ball(sc,n+'_body'+str(i),p,(.30*(1-.35*t),.31*(1-.3*t),.36),COL['obsidian'],2)
  if i%3==0:ball(sc,n+'_ridge'+str(i),(p[0],p[1]+.28,p[2]),(.12,.13,.18),COL['red'],1)
 # Segmented throat and abdomen plates plus dorsal spines.
 for i in range(12):
  p=body[min(len(body)-1,int(i*1.35))]
  ball(sc,n+'_belly_plate_'+str(i),(p[0],p[1]-.19,p[2]),(.22,.10,.24),COL['bone'],1)
  if i%2==0:
   point(sc,n+'_dorsal_spike_'+str(i),(p[0],p[1]+.22,p[2]),(p[0]+.05,p[1]+.52,p[2]-.06),.09,COL['bronze'])
 h=body[0];ball(sc,n+'_skull',(h[0],h[1]+.02,h[2]+.32),(.42,.36,.47),COL['bronze'])
 for side in [-1,1]:
  point(sc,n+'_horn'+str(side),(h[0]+side*.22,h[1]+.26,h[2]+.25),(h[0]+side*.5,h[1]+.68,h[2]+.05),.12,COL['bone']);ball(sc,n+'_eye'+str(side),(h[0]+side*.28,h[1]+.1,h[2]+.65),(.07,.06,.035),COL['red'],1)
  for z in [-1.1,1.2]:rod(sc,n+'_leg'+str(side)+str(z),(side*.35,1.35,z),(side*.65,.62,z+.18),.16,COL['bronze'])
  tri(sc,n+'_wing'+str(side),[(side*.22,1.75,-.1),(side*1.75,2.35,-.7),(side*.7,1.18,.4)],COL['red'])
 return sc
def gate():
 sc=trimesh.Scene();n='thanh_van_gate';cube(sc,n+'_foundation',(0,.12,0),(5,.25,1.4),COL['stone'])
 for s in [-1,1]:
  cube(sc,n+'_pillar'+str(s),(s*1.75,1.65,0),(.35,3.1,.35),COL['bronze'],.4);cube(sc,n+'_base'+str(s),(s*1.75,.38,0),(.75,.45,.75),COL['stone'])
 cube(sc,n+'_lintel',(0,3.15,0),(4,.4,.5),COL['night']);taper(sc,n+'_roof',3.3,3.68,2.45,1.8,COL['jade']);cube(sc,n+'_sign',(0,2.7,.29),(1.25,.55,.08),COL['gold'],.6)
 for x in [-1,0,1]:cube(sc,n+'_step'+str(x),(x*.9,.28,.9),(.85,.15,.7),COL['stone'])
 # Layered tiled eaves and hanging lanterns make the landmark readable from a distance.
 for side in [-1,1]:
  cube(sc,n+'_upper_eave_'+str(side),(side*.95,3.45,-.1),(1.5,.12,1.15),COL['bronze'],.35)
  rod(sc,n+'_banner_pole_'+str(side),(side*1.15,2.9,.34),(side*1.15,1.3,.34),.035,COL['gold'],10)
  tri(sc,n+'_banner_'+str(side),[(side*1.15,2.75,.36),(side*1.7,2.4,.36),(side*1.15,1.8,.36)],COL['jade'])
  ball(sc,n+'_lantern_'+str(side),(side*2.25,2.4,.35),(.18,.24,.18),COL['gold'],1)
 for i in range(7):
  x=(i-3)*.27
  rod(sc,n+'_sign_engraving_'+str(i),(x,2.55,.36),(x+.08,2.82,.36),.025,COL['silver'],8)
 return sc
def altar():
 sc=trimesh.Scene();n='long_uyen_altar';rod(sc,n+'_ring',(0,.05,0),(0,.22,0),4.5,COL['obsidian'],64)
 for i in range(12):
  a=math.tau*i/12;x,z=math.cos(a)*3.6,math.sin(a)*3.6;cube(sc,n+'_pillar'+str(i),(x,1.2,z),(.35,2.4,.35),COL['bronze'],.4);point(sc,n+'_spire'+str(i),(x,2.4,z),(x,3.15+(i%3)*.35,z),.2,COL['red'])
 rod(sc,n+'_seal',(0,.25,0),(0,.45,0),1.35,COL['gold'],48);return sc
def pines():
 sc=trimesh.Scene();n='van_hai_pines'
 for i in range(9):
  x=(i%3-1)*2.1;z=(i//3-1)*2.1;h=3+(i%4)*.6;rod(sc,n+'_trunk'+str(i),(x,0,z),(x,h*.65,z),.13,COL['bark'])
  for tier in range(4):
   y=h*(.35+tier*.15);r=h*(.3-tier*.045);point(sc,n+'_crown'+str(i)+str(tier),(x,y-r*.5,z),(x,y+r,z),r,COL['moss'])
 return sc
def world_height(x,z):
 return (.55*math.sin(x*.17)+.48*math.cos(z*.13)+.24*math.sin((x+z)*.24)
         +1.35*math.exp(-(((x-16)/9)**2+((z-16)/11)**2))
         +1.8*math.exp(-(((x-48)/10)**2+((z-48)/9)**2))
         +1.05*math.exp(-(((x-48)/12)**2+((z-16)/8)**2))
         -.35*math.exp(-((x-32)/3.4)**2))
def world_region(asset_id,label,biome,color,grid_x,grid_z):
 sc=trimesh.Scene();span=32.;n=81
 axis=np.linspace(-span/2,span/2,n,dtype=np.float32)
 lx,lz=np.meshgrid(axis,axis)
 # Chunk-local GLB coordinates; runtime streaming positions each chunk by its manifest origin.
 gx=lx+(grid_x+.5)*span;gz=lz+(grid_z+.5)*span
 heights=(.55*np.sin(gx*.17)+.48*np.cos(gz*.13)+.24*np.sin((gx+gz)*.24)
          +1.35*np.exp(-(((gx-16)/9)**2+((gz-16)/11)**2))
          +1.8*np.exp(-(((gx-48)/10)**2+((gz-48)/9)**2))
          +1.05*np.exp(-(((gx-48)/12)**2+((gz-16)/8)**2))
          -.35*np.exp(-((gx-32)/3.4)**2))
 verts=np.column_stack((lx.reshape(-1),heights.reshape(-1),lz.reshape(-1)))
 faces=[]
 for row in range(n-1):
  base=row*n
  for col in range(n-1):
   i=base+col;faces.extend(([i,i+1,i+n],[i+1,i+n+1,i+n]))
 terrain=trimesh.Trimesh(vertices=verts,faces=np.asarray(faces,dtype=np.int64),process=False)
 put(sc,asset_id+'_terrain',terrain,color,.04)
 center_x,center_z=(grid_x+.5)*span,(grid_z+.5)*span
 if biome in ('mist_marsh','jade_valley'):
  cube(sc,asset_id+'_river',(0,.025,0),(32,.05,2.2),COL['ice'],.1)
 rng=np.random.default_rng(20261225+grid_x*31+grid_z*17)
 for i in range(24):
  x=float(rng.uniform(-14,14));z=float(rng.uniform(-14,14))
  wx,wz=x+center_x,z+center_z;y=world_height(wx,wz)
  if biome in ('pine_forest','jade_valley','frost_ridge') and i<14:
   h=float(rng.uniform(2.8,5.8))
   rod(sc,asset_id+'_tree_trunk_'+str(i),(x,y,z),(x,y+h*.65,z),.12,COL['bark'])
   for tier in range(4):
    r=h*(.27-tier*.047);yy=y+h*(.36+tier*.15)
    point(sc,asset_id+'_tree_crown_'+str(i)+'_'+str(tier),(x,yy-r*.52,z),(x,yy+r,z),r,COL['moss'])
   for side in [-1,1]:
    ball(sc,asset_id+'_root_'+str(i)+'_'+str(side),(x+side*.2,y+.15,z),(.18,.16,.22),COL['bark'],1)
  else:
   scale=float(rng.uniform(.28,1.0))
   ball(sc,asset_id+'_rock_'+str(i),(x,y+scale*.35,z),(scale,scale*.7,scale*1.15),COL['stone'],2)
   if i%4==0:
    point(sc,asset_id+'_crystal_'+str(i),(x,y+scale*.4,z),(x+scale*.2,y+scale*1.7,z),scale*.18,COL['ice'] if biome=='frost_ridge' else COL['violet'])
 cy=world_height(center_x,center_z)
 rod(sc,asset_id+'_waystone',(0,cy,0),(0,cy+1.65,0),.24,COL['bronze'],16)
 ball(sc,asset_id+'_waystone_core',(0,cy+1.82,0),(.27,.27,.27),COL['gold'],2)
 for side in [-1,1]:
  cube(sc,asset_id+'_waystone_guard_'+str(side),(side*.72,cy+.68,0),(.18,1.25,.18),COL['stone'],.35)
 return sc

def textures(out):
 folder=out/'textures';folder.mkdir(parents=True,exist_ok=True);size=4096
 for name,dark,light,metal,seed in [('jade_silk',(8,39,42),(102,166,143),.12,1776),('abyss_scale',(13,17,28),(126,43,56),.48,9090)]:
  noise=Image.effect_noise((1024,1024),38).resize((size,size),Image.Resampling.LANCZOS);base=ImageOps.colorize(noise,black=dark,white=light).convert('RGB');draw=ImageDraw.Draw(base);step=96 if name=='jade_silk' else 72
  for y in range(0,size,step):draw.line((0,y,size,y),fill=tuple(int(v*.82) for v in light),width=2)
  for x in range(0,size,step):draw.line((x,0,x,size),fill=tuple(int(v*.72) for v in light),width=2)
  base.save(folder/(name+'_basecolor_4k.png'),optimize=False,compress_level=1)
  h=np.asarray(noise.resize((1024,1024)),dtype=np.float32)/255.;gy,gx=np.gradient(h);nx=np.clip(128-gx*700,0,255).astype('uint8');ny=np.clip(128-gy*700,0,255).astype('uint8');nz=np.full_like(nx,245)
  norm=Image.merge('RGB',(Image.fromarray(nx).resize((size,size)),Image.fromarray(ny).resize((size,size)),Image.fromarray(nz).resize((size,size))));norm.save(folder/(name+'_normal_4k.png'),optimize=False,compress_level=1)
  ao=Image.effect_noise((1024,1024),10).resize((size,size),Image.Resampling.LANCZOS).point(lambda p:max(150,min(255,int(p*.28+180))))
  rough=Image.effect_noise((1024,1024),18).resize((size,size),Image.Resampling.LANCZOS).point(lambda p:max(70,min(245,int(p*.42+130))))
  metal_img=Image.new('L',(size,size),int(metal*255));Image.merge('RGB',(ao,rough,metal_img)).save(folder/(name+'_orm_4k.png'),optimize=False,compress_level=1)
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--public-dir',default='public/aaa-assets');a=ap.parse_args();out=Path(a.public_dir);models=out/'models';models.mkdir(parents=True,exist_ok=True)
 specs=[('hero_thien_menh','hero','Thiên Mệnh',hero()),('hero_nguyet_ly','hero','Nguyệt Ly',hero(True)),('weapon_thien_menh_kiem','weapon','Thiên Mệnh Kiếm',sword('thien_menh',(130,177,184),COL['gold'],COL['night'])),('weapon_nguyet_anh_kiem','weapon','Nguyệt Ảnh Kiếm',sword('nguyet_anh',(185,211,225),COL['silver'],COL['violet'])),('creature_huyen_lang','creature','Huyền Lang',wolf()),('creature_lang_vuong','creature','Lang Vương',wolf(True)),('creature_moc_linh','creature','Mộc Linh',moclin()),('creature_thiet_giap_quy','creature','Thiết Giáp Quy',turtle()),('creature_u_minh_ho','creature','U Minh Hồ',fox()),('creature_phi_thien_xa','creature','Phi Thiên Xà',snake()),('boss_cuu_u_ma_long','boss','Cửu U Ma Long',dragon()),('environment_thanh_van_gate','environment','Cổng Thanh Vân Sơn Môn',gate()),('environment_long_uyen_altar','environment','Đàn phong ấn Long Uyên',altar()),('environment_van_hai_pines','environment','Rừng tùng Vân Hải',pines())]
 world_specs=[
  ('world_thanh_van','Thanh Vân Sơn','jade_valley',COL['jade'],0,0),
  ('world_van_hai','Vân Hải Tiên Lâm','pine_forest',COL['moss'],0,1),
  ('world_u_minh','U Minh Trạch','mist_marsh',COL['violet'],1,1),
  ('world_huyen_thiet','Huyền Thiết Sơn Mạch','frost_ridge',COL['stone'],2,1),
  ('world_long_uyen','Long Uyên Cấm Địa','abyss_rift',COL['obsidian'],2,0),
  ('world_thuong_co','Thượng Cổ Di Tích','ancient_ruins',COL['bronze'],1,0)
 ]
 world_map=[]
 for aid,label,biome,color,gx,gz in world_specs:
  specs.append((aid,'world_region',label,world_region(aid,label,biome,color,gx,gz)))
  world_map.append({'asset_id':aid,'label':label,'biome':biome,'grid':[gx,gz],'origin_m':[gx*32,gz*32],'size_m':[32,32],'neighbors':[]})
 for region in world_map:
  gx,gz=region['grid']
  region['neighbors']=[r['asset_id'] for r in world_map if r['asset_id']!=region['asset_id'] and abs(r['grid'][0]-gx)+abs(r['grid'][1]-gz)==1]

 catalog=[]
 for aid,cat,label,scene in specs:
  path=models/(aid+'.glb');blob=scene.export(file_type='glb');path.write_bytes(blob);loaded=trimesh.load(path,force='scene')
  if not loaded.geometry:raise RuntimeError('empty GLB '+aid)
  catalog.append({'asset_id':aid,'category':cat,'label':label,'path':'models/'+path.name,'format':'glb','mesh_count':len(loaded.geometry),'triangle_count':sum(len(g.faces) for g in loaded.geometry.values()),'bytes':len(blob),'provenance':'original-procedural-prototype','production_status':'blockout-not-final-sculpt'})
 textures(out)
 (out/'catalog.json').write_text(json.dumps({'game':'THIÊN MỆNH','pack_version':2,'coordinate_system':'Y-up, metres','models':catalog,'world_regions':world_map,'world_streaming_note':'Six adjacent 32m terrain tiles are greybox prototypes; no runtime streaming or production art is claimed.','texture_sets':[{'id':'jade_silk','resolution':4096,'maps':['basecolor','normal','orm']},{'id':'abyss_scale','resolution':4096,'maps':['basecolor','normal','orm']}]},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
 print(json.dumps({'models':len(catalog),'texture_sets':2,'resolution':4096,'directory':str(out)},ensure_ascii=False))
if __name__=='__main__':main()
