#version 300 es
precision highp float;
uniform vec2 uR,uP;
uniform float uT,uYl,uVoile;uniform vec2 uNd;
uniform vec4 uCam,uA,uShip,uBuoy,uHero,uHp,uGoal,uLune;
uniform vec3 uS,uSc,uC[8],uDg,uInk;
uniform sampler2D uN,uX;
out vec4 o;
#define F .83
#define cZ uC[0]
#define cM uC[1]
#define cH uC[2]
#define cG uC[3]
#define cL uC[4]
#define cS uC[5]
#define cW uC[6]
#define cT uC[7]
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float fb(vec2 u){return texture(uN,u).r*.58+texture(uN,u*2.7+.31).r*.29+texture(uN,u*6.9+.7).a*.13;}
vec3 ciel(vec3 d){
  float e=max(d.y,0.);
  vec3 c=mix(cH,cM,1.-exp(-e*8.5));
  c=mix(c,cZ,smoothstep(.06,.62,e));
  float s=max(dot(d,uS),0.);
  float az=max(dot(normalize(d.xz),normalize(uS.xz)),0.);
  float a2=az*az;a2*=a2;
  c+=cG*(pow(s,10.)*.22+pow(s,90.)*.4+exp(-e*11.)*a2*a2*.55);
  return c;
}
float lampes(float az,float k){ // feux de la côte
  if(az>-.12||az<-1.6)return 0.;
  float u=az*92.,i=floor(u),r=h1(vec2(i,3.));
  return step(.45,r)*smoothstep(k,0.,abs(fract(u)-.5))*(.35+r*.65);
}
float cote(float az){
  float g=smoothstep(-.1,-.28,az)*smoothstep(-2.2,-.9,az);
  return g*(.006+.011*texture(uN,vec2(az*.35,.3)).r+.003*texture(uN,vec2(az*3.,.6)).r);
}
vec4 nuages(vec3 d){
  if(d.y<.006)return vec4(0);
  vec2 u=d.xz/(d.y+.11)*.085+vec2(uT*.0013,uT*.0005);
  float n=fb(u),c=1.-uA.y;
  float w=smoothstep(c*.5+.2,c*.5+.42,n);
  if(w<.004)return vec4(0);
  float n2=fb(u+normalize(uS.xz+.001)*.022);
  float l=clamp((n-n2)*5.+.44,0.,1.);
  float s=max(dot(d,uS),0.);
  vec3 k=mix(cS,cL,l*(1.-w*.42));
  k+=cG*pow(s,7.)*(1.-w)*1.5+cG*pow(s,3.)*.12;
  float f=smoothstep(.0,.2,d.y);
  k=mix(cH+cG*.1,k,f*.85+.05);
  if(uLune.y>.5)w*=1.-.7*smoothstep(uLune.x*3.4,uLune.x*.7,acos(clamp(dot(d,uS),-1.,1.)));
  return vec4(k,w*smoothstep(0.,.07,d.y)*.94);
}
vec3 etoiles(vec3 d){
  vec2 u=vec2(atan(d.x,d.z),asin(d.y))*34.;
  vec3 c=vec3(0);
  for(int k=0;k<2;k++){
    vec2 i=floor(u),f=fract(u)-.5;float r=h1(i+float(k)*17.);
    vec2 q=vec2(h1(i+5.),h1(i+9.))-.5;
    float b=smoothstep(.72,1.,r);
    float tw=.75+.25*sin(uT*(1.+r*2.)+r*40.);
    c+=b*b*tw*smoothstep(.075+.05*b,0.,length(f-q*.7))*mix(vec3(.7,.82,1.),vec3(1.,.86,.7),h1(i+2.));
    u=u*1.9+7.;
  }
  float v=exp(-pow((d.y-.42-d.x*.55)*3.4,2.));
  c+=vec3(.035,.055,.11)*v*(.35+smoothstep(.35,.75,texture(uN,d.xy*.9+.2).r));
  return c;
}
void astre(vec3 d,inout vec3 c,float voile){
  vec3 x=normalize(cross(vec3(0,1,0),uS)),y=cross(uS,x);
  vec2 l=vec2(dot(d,x),dot(d,y));float r=uLune.x,q=length(l)/r;
  if(dot(d,uS)<0.)return;
  float px=1.6*F/uR.y/r;
  float m=smoothstep(1.+px,1.-px,q);
  if(uLune.y>.5){
    float ma=smoothstep(.38,.62,texture(uN,l/r*.105+vec2(.18,.42)).r*.75+texture(uN,l/r*.33+.1).r*.25);
    vec3 k=mix(vec3(1.,.97,.9),vec3(.6,.66,.74),ma*.75)*(1.-.32*q*q);
    // la vraie phase du jour : 0 nouvelle, .5 pleine ; à gauche ou à droite selon qu'elle décroît ou croît
    float fi=uA.w*6.2832;float ec=dot(vec3(l/r,sqrt(max(0.,1.-q*q))),vec3(sin(fi),0.,-cos(fi)));
    k*=mix(.05,1.,smoothstep(-.08,.22,ec));
    c=mix(c,k*uSc,m*voile);
    c+=cG*(exp(-max(q-1.,0.)*1.1)*.34+exp(-max(q-1.,0.)*.28)*.16)*(1.-m)*voile;
  }else c+=uSc*(m*1.6+exp(-max(q-1.,0.)*.7)*.5)*voile;
}
void anneau(vec3 d,inout vec3 c){
  vec3 x=normalize(cross(vec3(0,1,0),uS)),y=cross(uS,x);vec2 l=vec2(dot(d,x),dot(d,y))/uLune.x;
  if(dot(d,uS)<0.)return;
  float q=length(l),px=1.7*F/uR.y/uLune.x,a=fract(atan(l.x,l.y)/6.2832);
  float r=abs(q-1.62),e=smoothstep(.034+px,.034-px,r),v=uLune.w;
  float on=step(a,v);
  c+=vec3(1.,.93,.78)*(e*(on*.85+.12)+on*exp(-r*7.)*.10)*smoothstep(0.,.3,v);
  float b=v*6.2832;c+=vec3(1.,.9,.7)*smoothstep(.10,.06,length(l-vec2(sin(b),cos(b))*1.62))*smoothstep(0.,.3,v);
}
// --- trois-mâts : q en hauteurs de coque, étrave à droite, flottaison y=0
float sdB(vec2 p,vec2 b){vec2 d=abs(p)-b;return length(max(d,0.))+min(max(d.x,d.y),0.);}
float sdL(vec2 p,vec2 a,vec2 b){vec2 u=p-a,v=b-a;return length(u-v*clamp(dot(u,v)/dot(v,v),0.,1.));}
float sdT(vec2 p,vec2 a,vec2 b,vec2 c){ // demi-plans, sens horaire
  vec2 e=b-a,f=c-b,g=a-c;
  return max(max(dot(p-a,vec2(-e.y,e.x))/length(e),dot(p-b,vec2(-f.y,f.x))/length(f)),dot(p-c,vec2(-g.y,g.x))/length(g));
}
vec4 navire(vec2 q,float px,bool net){
  if(q.x>1.75||q.x<-6.||q.y>6.||q.y<-.4)return vec4(0);
  float y=clamp(q.y,0.,1.6);
  float xb=.34*pow(y,1.55)-.05*smoothstep(.25,0.,q.y);
  float pont=1.+.30*smoothstep(-2.4,.4,q.x)+.12*smoothstep(-4.,-5.6,q.x);
  float dc=max(max(q.x-xb,q.y-pont),-5.35-q.x+.3*(1.-y)*(1.-y)-.25*y);
  float a=smoothstep(px,-px,dc*.86);
  float nuit=uHp.w;
  vec3 c=vec3(0);
  if(a>0.){
    float bl=smoothstep(.082+px,.082-px,q.y);
    float li=smoothstep(.009+px,.009-px,abs(q.y-.098));
    vec3 k=mix(vec3(.0075,.044,.072),vec3(.285,.024,.011),bl);
    float L=1.;
    vec3 amb=cM*.55+cH*.35+cL*.12;
    if(net){
      k=mix(k,vec3(.72,.69,.6),li);
      vec2 g=vec2(q.x*1.9+.5*floor(q.y*3.7),q.y*3.7);
      vec2 f=abs(fract(g)-.5),id=floor(g);
      float jx=smoothstep(.4955,.499,f.x),jy=smoothstep(.491,.499,f.y);
      vec2 n=texture(uN,q*vec2(.21,.3)).gb-.5;
      L+=(n.y-n.x*.7)*.42+(h1(id)-.5)*.10;
      // chaque tôle est légèrement creusée entre ses membrures
      vec2 v=fract(g)-.5;L+=(v.y*.16-v.x*.07);
      L+=-(jx+jy*.55)*.17+smoothstep(.484,.491,f.y)*(1.-jy)*.05;
      L*=.955+.09*texture(uN,q*vec2(7.,.6)).a;
      // la mer renvoie sa lumière sur le flanc
      vec2 w=q*vec2(1.1,2.6)+(textureLod(uN,q*.5+uT*.004,1.).gb-.5)*.35;
      float c1=textureLod(uN,w*.16+vec2(uT*.006,-uT*.003),1.).r,c2=textureLod(uN,w*.19+vec2(-uT*.005,uT*.004)+.37,1.).r;
      float ca=pow(1.-min(1.,abs(c1-c2)*2.6),3.);
      ca*=exp(-max(q.y-.06,0.)*3.6);
      k+=k*ca*(cH*1.1+cG*1.2+vec3(.55,.45,.32)*nuit);
    }
    vec3 lum=min(amb*1.9+cG*.5,vec3(1.25));
    vec2 ll=(q-vec2(-1.0,.78))*vec2(.55,.95);
    lum+=nuit*(vec3(1.25,.98,.74)*exp(-dot(ll,ll)*1.5)*.85+vec3(.16,.26,.36));
    lum=mix(vec3(dot(lum,vec3(.35,.5,.15))),lum,.6);
    lum=min(lum,vec3(mix(1.4,.92,bl)));
    c=k*L*lum;c=mix(c,min(c,vec3(.33,.05,.03)),bl);
    if(!net)c=k*1.4*lum;
    c*=1.-.45*smoothstep(-.5,.02,q.x-xb)*smoothstep(0.,1.,y);
    c+=(cH+cG*.6)*.13*smoothstep(-.007,0.,q.x-xb);
    if(!net){vec2 hb=vec2(fract(q.x*2.6)-.5,(q.y-.74)*2.6);
      float hp=smoothstep(.22,.05,length(hb))*step(-4.9,q.x)*step(q.x,-.5);c+=hp*vec3(1.,.66,.3)*nuit*1.2;
      c=mix(c,vec3(.7,.66,.56)*lum,smoothstep(.05,.02,abs(q.y-pont+.14))*.7);}
  }
  if(a<.999&&q.y>.8){
    // mâture : trois mâts, un seul évalué par pixel
    float im=clamp(floor((-q.x-.05)/1.62),0.,2.);
    float xm=-.86-im*1.62,hm=im==1.?5.5:im==0.?5.1:4.5;
    vec2 m=q-vec2(xm,0.);
    float ds=sdB(m-vec2(0,hm*.5+.4),vec2(.026,hm*.5-.4));
    float v=(m.y-1.42)/(hm-1.75)*4.,it=clamp(floor(v),0.,3.),fv=v-it;
    float wb=.69-it*.115,wt=.69-(it+1.)*.115;
    float bom=.035*sin(uT*.5+im);
    float ar=.16*(1.-pow(m.x/wb,2.)); // pied de voile creusé
    float dv=max(abs(m.x+.06*fv+bom*sin(3.14*fv))-mix(wb,wt,fv),max((fv-.93)*.8,(ar-fv)*.8));
    if(v<0.||v>4.)dv=1.;
    float yd=(hm-1.75)/4.;
    float ve=min(abs(m.y-(1.42+yd*(it+.95))),abs(m.y-(1.42+yd*(it-.05))));
    ds=min(ds,max(ve-.02,abs(m.x)-wb-.05));
    // focs et beaupré
    float bp=sdL(q,vec2(.3,1.24),vec2(1.6,1.78))-.026;
    float f1=sdT(q,vec2(-.62,4.3),vec2(1.42,1.76),vec2(.1,1.72)),f2=sdT(q,vec2(-.55,3.4),vec2(.92,1.56),vec2(-.1,1.55));
    float et=min(sdL(q,vec2(-.86,5.05),vec2(1.6,1.78)),min(sdL(q,vec2(-2.48,5.4),vec2(-.86,1.4)),sdL(q,vec2(-4.1,4.4),vec2(-2.48,1.4))))-.004;
    ds=min(ds,bp);
    dv=min(dv,min(f1,f2));
    float av=smoothstep(px,-px,dv),ab=smoothstep(px,-px,ds),ae=smoothstep(px*1.4,0.,et)*.55;
    float cote2=clamp(.62-m.x*.55*sign(-uS.x+.001)+fv*.12,.2,1.);
    float contre=max(0.,dot(normalize(vec2(uS.x,uS.z)),vec2(-.55,.83)));
    vec3 vc=(cM*.42+cH*.42+cL*.2)*(.42+.62*cote2)+cG*(.35+contre*.9)*(.5+.5*fv);
    vc+=nuit*vec3(.10,.085,.06)*(1.2-fv*.4)*(1.-uA.x*.2);
    vec3 bc=(cM*.1+cH*.07)+nuit*vec3(.02,.014,.008);
    vec3 cs=mix(vc,bc,max(ab,ae*(1.-av)));
    float as=max(av*.97,max(ab,ae))*(1.-a);
    c=mix(cs,c,a);a=max(a,as);
    vec2 l1=q-vec2(-2.48,5.55),l2=q-vec2(.95,1.62);
    float ge=(exp(-length(l1)*7.)+exp(-length(l2)*9.)*.8)*nuit;
    c=c*a+vec3(1.,.8,.5)*ge*1.4;a=max(a,min(ge*1.3,.97));if(a>0.)c/=max(a,.001);
  }
  return vec4(c,a);
}
vec4 bouee(vec2 q,float px){
  if(abs(q.x)>1.6||q.y<-.35||q.y>2.6)return vec4(0);
  float t=.055*sin(uT*.9)+.03*sin(uT*1.37+1.);q.y+=.03*sin(uT*.75);
  q=vec2(q.x*cos(t)-q.y*sin(t),q.x*sin(t)+q.y*cos(t));
  float fl=max(sdB(q-vec2(0,.12),vec2(.52,.16))-.05,-1.);
  float ty=clamp((q.y-.3)/1.15,0.,1.);
  float w=mix(.36,.13,ty);
  float tr=max(abs(q.x)-w,max(.3-q.y,q.y-1.45));
  float cr=max(sdB(q-vec2(0,1.0),vec2(.2,.19)),-9.);
  float la=min(sdB(q-vec2(0,1.60),vec2(.055,.10))-.035,min(sdB(q-vec2(0,1.47),vec2(.15,.012)),sdB(q-vec2(0,1.79),vec2(.012,.09))));
  float cx=(fract((q.y-.3)*2.6)-.5)*2.;float gr=min(abs(abs(q.x)-w)-.024,min(abs(fract((q.y-.3)*2.6)-.5)/2.6-.014,abs(abs(q.x)-abs(cx)*w)*.8-.010));
  gr=max(gr,tr);
  float d=min(min(fl,cr),min(gr,la));
  float a=smoothstep(px,-px,d);
  float hw=fl<px?.55:cr<px?.22:w;float nx=clamp(q.x/hw,-1.,1.);float s=clamp(.28+.75*(nx*sign(uS.x)*.75+sqrt(1.-nx*nx*.9)*.45),0.,1.);
  vec3 k=mix(vec3(.50,.028,.018),vec3(.16,.012,.012),smoothstep(.12,-.1,q.y)*.8)*(.72+.5*textureLod(uN,q*vec2(.9,.5),1.).r);k=mix(k,vec3(.62,.58,.5),step(fl,px)*smoothstep(.03+px,.03-px,abs(q.y-.225)));
  vec3 lum=(cH*.7+cM*.4+cL*.25)*(.12+1.25*s*s)+cG*.4*s;
  vec3 c=k*(lum+uHp.w*(uDg*.5*exp(-max(1.5-q.y,0.)*1.2)+vec3(.10,.13,.18)));
  if(la<px){float co=exp(-dot((q-vec2(0,1.6))*vec2(12.,7.),(q-vec2(0,1.6))*vec2(12.,7.)));c=abs(q.y-1.6)<.135?mix(uDg*.55,uDg*1.4+vec3(.9,.7,.6),co):vec3(.03,.04,.05);}
  float ph=fract(uT/4.);float on=smoothstep(0.,.06,ph)*smoothstep(.62,.5,ph);on=mix(.25,1.,on);
  float r=length(q-vec2(0,1.62));
  vec3 gl=uDg*on*(exp(-r*7.)*1.2+exp(-r*2.6)*.16)*(.45+.55*uHp.w);
  a=max(a,0.);
  c=c*a+gl;float g=max(max(gl.r,gl.g),gl.b);
  float na=max(a,clamp(g,0.,.9));
  return vec4(c/max(na,.001),na);
}
vec4 objets(vec2 p,float mou){
  vec4 r=vec4(0);
  float px=1.3/uR.y+mou;
  vec4 b=bouee((p-uBuoy.xy)/uBuoy.z,px/uBuoy.z);
  if(uBuoy.w>.01){r=b;r.a*=uBuoy.w;}
  vec4 s=navire((p-uShip.xy)/uShip.z,px/uShip.z,uShip.w>.5);
  r=vec4(mix(r.rgb,s.rgb,s.a),max(r.a,s.a));
  return r;
}
vec3 phare(vec2 q,vec3 c){ // le phare d'Ouistreham, loin derrière
  float w=mix(.0052,.0036,clamp(q.y/.07,0.,1.));
  float a=smoothstep(1.2/uR.y,0.,abs(q.x)-w)*step(0.,q.y)*step(q.y,.066);
  vec3 k=mix(vec3(.8),vec3(.6,.07,.04),step(.043,q.y));
  c=mix(c,k*(cM*.6+cH*.5+uHp.w*.07),a);
  float ph=fract(uT/4.);float on=smoothstep(0.,.1,ph)*smoothstep(.78,.66,ph);
  float r=length(q-vec2(0,.066));
  c+=vec3(1.,.78,.45)*uHp.w*(exp(-r*210.)*2.+exp(-r*34.)*.3)*mix(.12,1.,on);
  return c;
}
vec3 mer(vec3 d,vec2 p,float yh){
  float t=1.55/max(-d.y,.0015);
  vec2 w=d.xz/length(d.xz)*t*sqrt(1.-d.y*d.y)+vec2(uP.x*3.,0.);
  float A=uA.z;
  vec2 n=(texture(uN,w*.0135+vec2(uT*.0036,uT*.0021)).gb-.5)*.62*A
        +(texture(uN,w*.043+vec2(-uT*.0055,uT*.0085)).gb-.5)*.8*A
        +(texture(uN,w*.127+vec2(uT*.016,uT*.013)).gb-.5)*.55
        +(texture(uN,w*.39+vec2(-uT*.03,uT*.036)).gb-.5)*.3;
  float loin=smoothstep(4.,120.,t);
  n*=mix(.62,.42,loin);
  vec3 N=normalize(vec3(n.x,1.,n.y));
  vec3 R=reflect(d,N);R.y=abs(R.y)+.045*loin+.012;R=normalize(R);
  float fr=.03+.97*pow(1.-clamp(dot(-d,N),0.,1.),4.2);
  fr=mix(fr,.62,loin*.75);
  vec3 s=ciel(R);
  vec4 nu=nuages(R);s=mix(s,nu.rgb,nu.a*.7);
  vec3 c=cW*(1.+n.y*1.7)+cW*cH*.35;
  c=mix(c,s,fr*.92);
  // miroitement
  float q=max(dot(R,uS),0.);
  float gl=pow(q,900.)*9.+pow(q,160.)*1.1+pow(q,26.)*.1;
  c+=uSc*gl*uLune.z;
  // reflets des feux
  float az=atan(d.x,d.z)+n.x*.03;
  float dep=-d.y;
  c+=vec3(1.,.66,.3)*uHp.w*lampes(az,.42)*exp(-dep*26.)*.32;
  // ce qui est posé sur l'eau s'y reflète
  float dy=yh-p.y;
  vec2 m=vec2(p.x+n.x*(.03+dy*.16),yh+dy*1.0+n.y*(.03+dy*.95));
  if(uHp.y>.003){
    vec2 u=(m-uHero.xy)/uHero.zw;u.y-=uHp.x;
    float s0=dy*.05+.004;
    float a=texture(uX,vec2(u.x,1.-u.y)).a*.4+texture(uX,vec2(u.x+n.x*.02,1.-u.y-s0)).a*.3+texture(uX,vec2(u.x-n.x*.02,1.-u.y+s0)).a*.3;
    if(u.x<0.||u.x>1.||u.y<0.||u.y>1.)a=0.;
    c=mix(c,uInk,a*uHp.y*exp(-dy*7.5)*.8);
  }
  float ys=uShip.y,dz=ys-p.y;
  if(dz>-.012&&(p.x<uShip.x+uShip.z*2.)){dz=max(dz,.0005);
    vec2 k=vec2(p.x+n.x*(.02+.1*dz),ys+dz+n.y*(.02+.6*dz));
    vec4 b=navire((k-uShip.xy)/uShip.z,(.004+dz*.06)/uShip.z,uShip.w>.5);
    c=mix(c,b.rgb*.8,b.a*.72*exp(-dz*2.4/max(uShip.z*3.,.2)));
  }
  float yb=uBuoy.y,db=yb-p.y;
  if(db>-.0&&uBuoy.w>.01){
    vec2 k=vec2(p.x+n.x*(.03+.16*db),yb+db+n.y*(.03+.9*db));
    vec4 b=bouee((k-uBuoy.xy)/uBuoy.z,(.004+db*.06)/uBuoy.z);
    c=mix(c,b.rgb*.85,b.a*.7*uBuoy.w*exp(-db*2.));
  }
  // la lumière de l'objectif, sous la surface
  vec2 g=(p-uGoal.xy)*vec2(.55,1.)+n*.05;
  c+=vec3(1.,.55,.18)*uGoal.z*(exp(-dot(g,g)*120.)+.25*exp(-dot(g,g)*22.));
  c=min(c,vec3(1.3));
  c=mix(c,(cW*.40+cM*.012)*(1.+n.y*1.7+n.x*.8),smoothstep(.035,.175,yh-p.y)*uGoal.z*2.94*.93);
  c=mix(c,cH+cG*.2*pow(max(dot(normalize(vec3(d.x,0,d.z)),normalize(vec3(uS.x,0,uS.z))),0.),6.),smoothstep(.026,0.,-d.y)*.82);
  return c;
}
vec3 cimes(vec3 d,vec3 c){ // cumulus à l'horizon
  float az=atan(d.x,d.z);
  for(int k=0;k<2;k++){
    float f=float(k),e=d.y-(-.012-.012*f);vec2 u=vec2(az*(.9+f*.5)+uT*.0006*(1.+f)+f*.37,e*1.5);
    float b=texture(uN,vec2(u.x*.55,.2+f*.3)).r,t=(.05+.10*smoothstep(.35,.8,b))*(1.-.35*f);
    float bo=texture(uN,u*vec2(1.6,1.9)).r*.65+texture(uN,u*vec2(4.6,5.)+.2).r*.35;
    float dd=t*(.45+1.05*bo)-e;float a=smoothstep(0.,.012,dd);
    float n2=texture(uN,u*vec2(1.6,1.9)+vec2(sign(uS.x)*.022,.03)).r*.65+texture(uN,u*vec2(4.6,5.)+.2+vec2(sign(uS.x)*.03,.04)).r*.35;
    float l=clamp((bo-n2)*3.4+.42+.45*(e/t),0.,1.);
    float s=max(dot(d,uS),0.);
    vec3 q=mix(cS*.8+cM*.12,cL*1.05,l)+cG*pow(s,6.)*(.25+.9*smoothstep(.03,0.,dd));
    q=mix(q,cH,.42-.22*f);
    c=mix(c,q,a*smoothstep(-.03,.01,e)*.96);
  }
  return c;
}
vec3 merNuages(vec3 d){
  float t=1./max(-d.y,.004);
  vec2 b=d.xz*t*.034+vec2(uT*.0012,0);
  float n=0.;vec2 w=b;
  // relief : trois pas de parallaxe suffisent à lui donner du volume
  for(int i=0;i<3;i++){n=texture(uN,w).r*.72+texture(uN,w*2.9+.3).r*.28;w=b-d.xz*t*.034*(n-.5)*.42;}
  float fi=texture(uN,w*7.+.7).a;n=n*.88+fi*.12;
  vec2 so=normalize(uS.xz+.001)*.03;
  float n2=texture(uN,w+so).r*.72+texture(uN,(w+so)*2.9+.3).r*.28;
  float l=clamp((n-n2)*6.+.42,0.,1.)*smoothstep(.2,.66,n);
  float s=max(dot(normalize(vec3(d.x,0.,d.z)),normalize(vec3(uS.x,0.,uS.z))),0.);
  vec3 c=mix(cS*.55+cM*.05,cL*1.12,l);
  c+=cG*pow(s,5.)*(.25+l*.9)+uSc*pow(s,24.)*l*.16;
  return mix(c,mix(cH,cL,.25)+cG*.3*pow(s,4.),smoothstep(.11,.0,-d.y)*.7);
}
vec3 fond(vec2 p,float v){
  // v : distance sous la surface
  vec3 jour=vec3(.004,.05,.075)*(.25+1.1*dot(cW,vec3(.3,.8,.9))*8.)+cW*.35;
  float pr=clamp(v*.72,0.,1.);
  vec3 c=mix(jour*1.3+cH*.06+cM*.05,jour*.07+vec3(.0004,.005,.011),pow(pr,.42));
  float lx=uS.x*.5;
  vec2 k=p-vec2(lx,uYl+.42);
  float an=atan(k.x,-k.y);
  float r=textureLod(uN,vec2(an*.32+uT*.0025,uT*.003+v*.04),2.).r*textureLod(uN,vec2(an*.8-uT*.004,.3+uT*.003+v*.05),2.).r;
  c+=(cG*.7+cH*.45+cM*.3)*smoothstep(.16,.5,r)*exp(-v*vec3(7.,2.9,2.3))*.62;
  // la surface vue d'en dessous
  float z=.05/(v+.035);
  vec2 su=vec2(p.x*z*1.1,z*.7)+uT*.012;
  float ca=pow(1.-abs(texture(uN,su*.35).r-texture(uN,su*.41+.4).r)*3.4,6.);
  c+=(cH*.9+cG*.6+cM*.3)*max(ca,0.)*exp(-v*vec3(16.,11.,9.))*.8;
  // neige marine
  for(int i=0;i<3;i++){
    float f=float(i);vec2 u=p*(7.+f*6.)+vec2(sin(uT*.05+f)*.6,uT*(.035+.02*f))+f*9.+vec2(uP.x*2.,uP.y*(3.+f*2.));
    vec2 g=floor(u);float h=h1(g);
    vec2 q=fract(u)-.5-(vec2(h1(g+3.),h1(g+7.))-.5)*.7;
    c+=(cH*vec3(.2,.4,.45)+vec3(.04,.08,.09))*step(.78,h)*smoothstep(.04+.03*f,0.,length(q))*(.3+.4*h)*exp(-v*.7);
  }
  // l'objectif : une lampe à rejoindre
  vec2 g=p-uGoal.xy;float r2=length(g);
  float ph=.94+.06*sin(uT*.8);
  c+=vec3(1.,.60,.23)*uGoal.w*ph*(exp(-r2*6.)*.13+exp(-r2*18.)*.55+.0016/(r2*r2+.0011));
  return c;
}
void main(){
  vec2 p=(gl_FragCoord.xy-.5*uR)/uR.y;
  float yh=-tan(uCam.y)/F;
  float yl=uYl+.012*sin(p.x*7.+uT*1.7)+.007*sin(p.x*15.-uT*2.3)+.02*sin(p.x*2.3+uT*.9);
  vec3 c;
  if(p.y<yl&&uYl>-.6)c=fond(p,yl-p.y);
  else{
    float cr=cos(uCam.z),sr=sin(uCam.z);
    vec2 q=mat2(cr,sr,-sr,cr)*p;
    vec3 d=normalize(vec3(q*F,1.));
    float cp=cos(uCam.y),sp=sin(uCam.y);
    d.yz=vec2(d.y*cp+d.z*sp,d.z*cp-d.y*sp);
    float cy=cos(uCam.x),sy=sin(uCam.x);
    d.xz=vec2(d.x*cy+d.z*sy,d.z*cy-d.x*sy);
    float haut=smoothstep(.46,.54,uP.y);
    if(d.y>0.){
      c=ciel(d);
      vec4 n=nuages(d);n.a*=1.-haut*.86*smoothstep(.0,.25,d.y+.1);
      c+=etoiles(d)*uA.x*(1.-n.a)*smoothstep(.02,.2,d.y)*(1.+haut*.9);
      astre(d,c,1.-n.a*.8);
      c=mix(c,n.rgb,n.a);
      if(haut>.5)c=cimes(d,c);
      if(uLune.w>.01)anneau(d,c);
      if(haut<.5){
        float az=atan(d.x,d.z),hc=cote(az);
        float a=smoothstep(hc+.0012,hc-.0004,d.y);
        c=mix(c,cT,a);
        c+=vec3(1.,.66,.32)*uHp.w*lampes(az,.13)*smoothstep(.0032,0.,abs(d.y-.0045))*1.5;
        float la=az+.43;if(abs(la)<.12)c=phare(vec2(la/F,d.y/F-.008),c);
      }
    }else c=haut>.5?merNuages(d):mer(d,q,yh);
    if(uP.y<.6){vec4 ob=objets(q,0.);
      // sous la flottaison de l'objet, c'est l'eau
      float fl=(ob.a>0.&&q.x<uShip.x+uShip.z*1.5&&q.x>uShip.x-uShip.z*6.)?uShip.y:uBuoy.y;
      float ond=.0025*sin(q.x*40.+uT*1.3)+.002*sin(q.x*90.-uT);
      ob.a*=smoothstep(fl-.002+ond*uShip.w,fl+.002+ond*uShip.w,q.y);
      c=mix(c,ob.rgb,ob.a);
    }
    float br=exp(-pow((uP.y-.48)*6.5,2.));
    c=mix(c,mix(cS,cL,.55+.3*(texture(uN,p*.25+uP.y).r-.5)*2.),br*.93);
    if(uYl>-.6)c+=(cH+cG)*.5*exp(-(p.y-yl)*160.);
  }
  c*=1.-(uNd.x*smoothstep(.285,.375,p.y)+uNd.y*smoothstep(-.20,-.38,p.y))*step(uYl,-.6); // filtre dégradé de photographe
  // les pages denses se posent sur une eau de nuit : le monde reste derrière, assourdi
  c=mix(c,c*.13+vec3(.0035,.024,.038)*(1.+.5*(textureLod(uN,p*.4+uT*.002,2.).r-.5)),uVoile);
  // l'œil s'ouvre depuis l'horizon
  float rv=uHp.z;
  float k=clamp(rv*1.55-abs(p.y-yh)*1.15*(1.-rv),0.,1.);
  c*=k*k*(3.-2.*k);
  c+=(cH*.8+vec3(.2,.16,.12))*exp(-abs(p.y-yh)*320.)*smoothstep(0.,.18,rv)*(1.-smoothstep(.25,.75,rv))*smoothstep(rv*2.6,rv*2.6-.4,abs(p.x));
  c*=1.-.16*smoothstep(.55,1.25,length(p*vec2(.8,1.15)));
  c=max(c,0.);c=mix(c,1.-exp(-c*1.05),smoothstep(.55,1.4,max(c.r,max(c.g,c.b))));
  c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
  float gr=h1(gl_FragCoord.xy+fract(uT)*61.)+h1(gl_FragCoord.xy*1.3+fract(uT*1.7)*37.)-1.;
  o=vec4(c+gr*(.006+.005*(1.-c.g)),1.);
}
