#version 300 es
precision highp float;
// Le peintre compile plusieurs versions de ce dessin (dessins.ts), de la plus rapide à la plus complète :
// BOUEE, GREEMENT (le navire au loin), PRES (ses tôles), HAUT (au-dessus des nuages), FOND (sous l'eau), LUNE,
// DETAILS (la main, la pluie, la neige, les voiliers, le sable), et TEMPETE, qui ajoute tempete.frag.
#if defined(GREEMENT)||defined(PRES)
#define NAVIRE
#endif
uniform vec2 uR,uP;
uniform float uT,uYl,uVoile;uniform vec3 uNd;
uniform vec4 uCam,uA,uShip,uBuoy,uHero,uHp,uGoal,uLune;
uniform vec3 uS,uSc,uC[8],uDg,uInk,uAs,uMa;
uniform vec4 uMt,uPav; // pluie, neige, brume, éclair ; pavillon du grand mât
uniform vec4 uMain,uSi[24],uRo[4],uBu[3];uniform float uVa[4];uniform ivec3 uNb; // la main, et ce qu'elle laisse (main.ts)
uniform vec3 uBal;uniform vec4 uNu;uniform float uNe; // balancements ; lune sous le voile : place, rayon, force, éclat
uniform vec4 uOm[12];uniform float uOf[12];uniform int uNo; // l'ombre des textes (ombres.ts)
uniform sampler2D uN,uX,uPe;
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
#ifdef TEMPETE
uniform vec4 uFo,uHo; // la foudre : azimut, graine, force du trait, lueur ; la mer : œil, rafale, angle du phare, houle
uniform vec4 uOn[4]; // les quatre houles : vecteur d'onde, phase, hauteur
#define FL (vec3(.56,.70,1.)*uFo.w)
#else
#define FL vec3(0)
#endif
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
float tache(vec2 l,vec2 c,vec2 r){vec2 d=(l-c)/r;return exp(-dot(d,d)*1.6);}
vec3 lune(vec2 l,float q){
#ifdef LUNE
  // les vraies mers de la face visible, bords rongés par le bruit
  vec2 b=(textureLod(uN,l*.11+.3,0.).gb-.5)*.34,k=l+b;
  float ma=tache(k,vec2(-.30,.44),vec2(.36,.32))+tache(k,vec2(.24,.42),vec2(.24,.22))+tache(k,vec2(.42,.14),vec2(.30,.24))
    +tache(k,vec2(.76,.28),vec2(.12,.16))+tache(k,vec2(.72,-.08),vec2(.17,.24))+tache(k,vec2(.48,-.26),vec2(.13,.13))
    +tache(k,vec2(-.62,.16),vec2(.30,.46))+tache(k,vec2(-.60,-.38),vec2(.15,.15))+tache(k,vec2(-.24,-.34),vec2(.28,.20))
    +tache(k,vec2(-.04,.80),vec2(.52,.08))*.6;
  ma=smoothstep(.18,.85,ma)*(.72+.5*textureLod(uN,l*.23+.1,0.).r);
  vec2 ty=l-vec2(-.13,-.70);float rt=length(ty); // Tycho et ses rayons
  float ra=smoothstep(.62,.95,textureLod(uN,vec2(atan(ty.x,ty.y)*.6366,.13),0.).r)*exp(-rt*2.2)*.5+exp(-rt*rt*420.)*.5;
  float gr=(textureLod(uN,l*.62,0.).a-.5)*.16;
  vec3 k2=mix(vec3(1.,.965,.89),vec3(.47,.50,.56),clamp(ma,0.,1.))*(1.+gr+ra)*(1.-.30*q*q*q);
  float fi=uA.w*6.2832;float ec=dot(vec3(l,sqrt(max(0.,1.-q*q))),vec3(sin(fi),0.,-cos(fi)));
  k2*=mix(.03,1.,smoothstep(-.06,.20,ec));
  return k2;
#else
  return vec3(0);
#endif
}
void astre(vec2 p,vec3 lu,inout vec3 c,float voile){ // en coordonnées d'écran : le disque reste rond partout
  if(uAs.z<=0.)return;
  vec2 l=(p-uAs.xy)/uAs.z;float q=length(l);
  if(q>46.)return;
  float px=1.3/uR.y/uAs.z,m=smoothstep(1.+px,1.-px,q);
  if(uLune.y>.5){
    if(q<1.1){
      c=mix(c,lu*uSc,m*voile);
    }
    c+=cG*(exp(-max(q-1.,0.)*1.1)*.30+exp(-max(q-1.,0.)*.28)*.16)*(1.-m)*voile;
  }else{
    // le disque, sa couronne, et le voile chaud qu'il jette sur la brume
    c+=uSc*(m*(1.9-.5*q*q)+exp(-max(q-1.,0.)*.9)*.55+exp(-max(q-1.,0.)*.22)*.10)*voile;
  }
}
void anneau(vec2 p,inout vec3 c){
  if(uAs.z<=0.)return;
  vec2 l=(p-uAs.xy)/uAs.z;
  float q=length(l),px=1.4/uR.y/uAs.z,a=fract(atan(l.x,l.y)/6.2832);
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
// La main tient une lumière au ras de la tôle : un fanal la nuit, un reflet froid le jour. Rasante, elle montre le
// grain, les soudures, les rivets. Bornée : l'encre claire se lit dessous.
vec3 eclairer(vec2 q,vec2 nb,vec3 c){
#ifdef DETAILS

  vec2 v=(uMain.xy-uShip.xy)/uShip.z-q;
  float nu=smoothstep(.02,.35,uHp.w);
  vec2 e=v*mix(vec2(1.5,.60),vec2(1.),nu);float d2=dot(e,e);
  if(d2>.5)return c;
  float d=length(v),ha=exp(-d2*mix(20.,15.,nu))*uMain.z,co=exp(-d2*46.);
  // une face de chaque relief prend tout, l'autre rien
  float re=clamp(1.+1.7*dot(nb,v)/(d+.05),.25,2.1)*(.84+.32*textureLod(uN,q*vec2(11.,8.),.5).a);
  vec3 N=normalize(vec3(nb*.8,1.)),h=normalize(normalize(vec3(v,.16))+vec3(0,0,1));
  float sp=pow(max(dot(N,h),0.),60.);
  float y=dot(c,vec3(.2126,.7152,.0722)),b=mix(max(y,.052),.074,co)*re;
  vec3 t=mix(vec3(.24,1.12,1.95),vec3(1.80,.86,.22),nu);
  c=mix(c*mix(1.,re,ha),mix(c/max(y,.004),t,.10+.74*co)*b,ha*.92);
  return c+t*ha*sp*mix(.012,.02,nu);

#else
  return c;
#endif
}
vec4 navire(vec2 q,float px,float net){ // net : 0 au loin (gréement, sabords), 1 à couple (tôles)
  if(q.x>1.75||q.x<-6.35||q.y>6.7||q.y<-.4)return vec4(0);
  float y=clamp(q.y,0.,1.6);
  float xb=.34*pow(y,1.55)-.05*smoothstep(.25,0.,q.y);
  float pont=1.+.30*smoothstep(-2.4,.4,q.x)+.12*smoothstep(-4.,-5.6,q.x);
  float dc=max(max(q.x-xb,q.y-pont),-5.35-q.x+.3*(1.-y)*(1.-y)-.25*y);
  float a=smoothstep(px,-px,dc*.86);
  float nuit=uHp.w;
  vec3 c=vec3(0);
  vec3 amb=cM*.55+cH*.35+cL*.12+FL*.55;
  if(a>0.){
    float bl=smoothstep(.082+px,.082-px,q.y);
    float li=smoothstep(.009+px,.009-px,abs(q.y-.098));
    vec3 k=mix(vec3(.0075,.044,.072),vec3(.285,.024,.011),bl),kl=k;
    float L=1.;
    vec3 lum=min(amb*1.9+cG*.5,vec3(1.25));
    vec2 ll=(q-vec2(-1.0,.78))*vec2(.55,.95);
    vec3 lumn=nuit*(vec3(1.25,.98,.74)*exp(-dot(ll,ll)*1.5)*mix(.85,.40,net)+vec3(.16,.26,.36));
    lum+=lumn;
    lum=mix(vec3(dot(lum,vec3(.35,.5,.15))),lum,.6);
    lum=min(lum,vec3(mix(1.4,.92,bl)));
    vec3 cn=vec3(0),cl=vec3(0);
#ifdef PRES
    if(net>0.){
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
      // deux rangs de rivets le long des virures, un cordon de soudure aux abouts
      vec2 nb=n*.12+v*vec2(.10,.22);
      float fin=smoothstep(.0034,.0012,px);
      float sy=(fract(q.y*3.7+.5)-.5)/3.7,sx0=(fract(g.x+.5)-.5)/1.9;
      vec2 ri=vec2((fract(q.x/.034)-.5)*.034,abs(sy)-.0155)/.0041;
      float rr=length(ri),rm=smoothstep(1.+px*240.,1.-px*240.,rr)*fin;
      ri.y*=sign(sy);
      nb+=ri*rm*1.5;
      L+=rm*(.10-.16*dot(ri,vec2(.45,-.75)))-.20*fin*smoothstep(1.75,1.,rr)*(1.-rm)*smoothstep(-.3,.8,dot(ri,vec2(.4,-.8)));
      float so=smoothstep(.0052+px,.0052-px,abs(sx0-.0005))*fin;
      nb+=so*vec2(sx0/.0052,sin(q.y*1050.+sin(q.x*900.))*.55)*1.1;
      L+=so*(.07+.07*sin(q.y*1050.)*smoothstep(.0016,.0008,px));
      // l'eau a coulé des rivets : des traînées pâles, quelques larmes de rouille
      float hb=(1.-fract(q.y*3.7))*.27; // sous la virure
      float co=smoothstep(.60,.92,texture(uN,vec2(q.x*2.3+id.y*.37,.11+id.y*.21)).r)*smoothstep(.0,.012,hb)*exp(-hb*(7.+9.*h1(id+4.)));
      float ro=co*smoothstep(.55,.85,texture(uN,vec2(q.x*9.,q.y*.35+.6)).a);
      L*=1.+co*.10;k=mix(k,k*.62+vec3(.034,.012,.004),ro*.7);
      // au pochoir : le nom à l'arrière, les tirants d'eau à l'étrave
      float pe=0.;
      if(q.x<-3.1&&q.x>-5.1){vec2 z=(q-vec2(-5.06,.33))/vec2(1.88,.47);if(z.y>0.&&z.y<1.)pe=textureLod(uPe,vec2(z.x,(1.-z.y)*.75),max(0.,log2(630.*px))).a;}
      else if(q.x>-.2){
        float r0=floor((q.y-.012)/.068);
        if(r0>=0.&&r0<12.){
          float yc=(r0+.5)*.068+.012;
          vec2 z=(q-vec2(.34*pow(yc,1.55)-.0505,yc-.021))/vec2(.044,.043);
          if(abs(z.x)<.5&&z.y>0.&&z.y<1.)pe=textureLod(uPe,vec2((r0+.5+z.x)/12.,1.-z.y*.25),max(0.,log2(2200.*px))).a;
        }
      }
      if(pe>0.)k=mix(k,vec3(.70,.67,.58),pe*(.84-.62*smoothstep(.50,.80,texture(uN,q*vec2(6.1,.7)+.4).a)*smoothstep(.42,.72,texture(uN,q*vec2(.9,1.3)+.2).r)));
      // la mer renvoie sa lumière sur le flanc
      vec2 w=q*vec2(1.1,2.6)+(textureLod(uN,q*.5+uT*.004,1.).gb-.5)*.35;
      float c1=textureLod(uN,w*.16+vec2(uT*.006,-uT*.003),1.).r,c2=textureLod(uN,w*.19+vec2(-uT*.005,uT*.004)+.37,1.).r;
      float ca=pow(1.-min(1.,abs(c1-c2)*2.6),3.);
      ca*=exp(-max(q.y-.06,0.)*3.6);
      k+=k*ca*(cH*1.1+cG*1.2+vec3(.55,.45,.32)*nuit);
      cn=k*L*lum;cn=mix(cn,min(cn,vec3(.33,.05,.03)),bl);
#ifdef TEMPETE
      // la coque ruisselle : des filets s'attardent aux virures, se rejoignent, et filent
      float ru=texture(uN,vec2(q.x*1.7+.03*sin(q.y*9.),q.y*.09+uT*.030)).r;
      vec2 fq=vec2(q.x*31.+(ru-.5)*.9,q.y*.55+uT*.26);float fc=floor(fq.x),fh=h1(vec2(fc,5.)),fy=fract(fq.y*(.7+fh)+fh*7.);
      float fx=abs(fract(fq.x)-.5+(texture(uN,vec2(fc*.13,q.y*.5)).r-.5)*.36);
      float fil=smoothstep(.07,.0,fx)*smoothstep(0.,.55,fy)*smoothstep(1.,.93,fy)*step(.42,fh)*smoothstep(.36,.56,ru);
      cn*=1.-.16*smoothstep(.34,.60,ru);
      cn+=(min(cH,vec3(.4))*.16+cL*.10+vec3(.020,.026,.034)*nuit+FL*.10)*fil;
#endif
      if(uMain.z>.003)cn=eclairer(q,nb,cn);
    }
#endif
#ifdef GREEMENT
    if(net<1.){
      // au loin : la batterie blanche et ses sabords, le liston, le bordé
      float yr=q.y-pont;
      vec3 creme=vec3(.70,.65,.54);
      kl=mix(kl,creme,smoothstep(px,-px,abs(yr+.31)-.105)*.92);
      float hx=(fract(q.x*2.15+.2)-.5)/2.15;
      float sab=smoothstep(px,-px,max(abs(hx)-.072,abs(yr+.31)-.058))*step(-5.04,q.x)*step(q.x,.02);
      kl=mix(kl,vec3(.010,.026,.040),sab);
      kl=mix(kl,creme,smoothstep(px,-px,abs(yr+.045)-.02)*.8);
      kl*=1.-.16*smoothstep(.40,.5,abs(fract(q.y*8.)-.5))*smoothstep(.035,.012,px);
      cl=kl*1.4*lum*(.66+.46*smoothstep(.0,1.2,q.y));
      cl+=sab*vec3(1.,.60,.24)*nuit*1.5+exp(-abs(yr+.31)*9.)*vec3(1.,.6,.25)*nuit*.05;
    }
#endif
    c=mix(cl,cn,net);
    c*=1.-.45*smoothstep(-.5,.02,q.x-xb)*smoothstep(0.,1.,y);
    c+=(cH+cG*.6)*.13*smoothstep(-.007,0.,q.x-xb);
  }
#ifdef GREEMENT
  if(a<.999&&q.y>.8&&net<.999){
    // mâture : trois mâts, un seul évalué par pixel
    float im=clamp(floor((-q.x-.05)/1.62),0.,2.);
    float xm=-.86-im*1.62,hm=im==1.?5.5:im==0.?5.1:4.5;
    vec2 m=q-vec2(xm,0.);
    float ds=sdB(m-vec2(0,hm*.5+.4),vec2(.024+.016*smoothstep(4.,1.,m.y),hm*.5-.4));
    float yd=(hm-1.75)/4.,v=(m.y-1.42)/yd,it=clamp(floor(v),0.,3.),fv=v-it;
    float wb=.70-it*.115,wt=.70-(it+1.)*.115;
    float bom=.035*sin(uT*.5+im)+.03;
    float xs=m.x+.06*fv+bom*sin(3.14*fv),wl=mix(wb,wt,fv);
    float ar=.17*(1.-pow(m.x/wb,2.)); // pied de voile creusé
    float dv=max(abs(xs)-wl,max((fv-.94)*yd,(ar-fv)*yd));
    if(v<0.||v>4.)dv=1.;
    float ve=min(abs(m.y-(1.42+yd*(it+.96))),abs(m.y-(1.42+yd*(it-.04))));
#ifdef TEMPETE
    // voiles réduites : les huniers seuls, au bas ris ; le reste est serré sur les vergues
    if(it!=1.)dv=1.;else dv=max(dv,(fv-.80)*yd);
    dv=min(dv,max(ve-.040-.012*sin(m.x*31.+im),abs(m.x)-wb+.02));
#endif
    float dy=max(ve-.017,abs(m.x)-wb-.055); // vergues
    // voiles d'étai, brigantine, beaupré
    float bp=sdL(q,vec2(.3,1.24),vec2(1.6,1.78))-.024;
    float f1=sdT(q,vec2(-.62,4.42),vec2(1.44,1.78),vec2(.18,1.74)),f2=sdT(q,vec2(-.60,3.75),vec2(1.02,1.62),vec2(-.06,1.58)),f3=sdT(q,vec2(-.58,3.),vec2(.62,1.46),vec2(-.24,1.44));
    float fo=min(f1,min(f2,f3));
#ifdef TEMPETE
    f1=f2=1.;fo=f3; // le petit foc
#endif
    float br=min(sdT(q,vec2(-5.36,3.72),vec2(-4.14,3.05),vec2(-4.14,1.45)),sdT(q,vec2(-5.36,3.72),vec2(-4.13,1.45),vec2(-5.56,1.5)));
#ifdef TEMPETE
    br=1.;
#endif
    float cor=min(sdL(q,vec2(-5.4,3.76),vec2(-4.1,3.04)),sdL(q,vec2(-5.62,1.47),vec2(-4.1,1.42)))-.016;
    // haubans et étais
    vec2 mh=vec2(abs(m.x),m.y);
    float et=min(min(sdL(q,vec2(-.86,5.05),vec2(1.6,1.78)),min(sdL(q,vec2(-2.48,5.4),vec2(-.86,1.4)),sdL(q,vec2(-4.1,4.4),vec2(-2.48,1.4)))),min(sdL(mh,vec2(.02,3.1),vec2(.40,1.1)),sdL(mh,vec2(.02,2.9),vec2(.24,1.1))))-.003;
    ds=min(min(ds,bp),cor);
    float cab=min(sdB(q-vec2(-1.67,pont+.05),vec2(.33,.10)),sdB(q-vec2(-3.30,pont+.04),vec2(.28,.09)));
    float av=smoothstep(px,-px,dv),aj=smoothstep(px,-px,fo),ab=smoothstep(px,-px,ds),ay=smoothstep(px,-px,dy),ae=smoothstep(px*1.4,0.,et)*.5,ag=smoothstep(px,-px,br),ac=smoothstep(px,-px,cab);
    float sx=clamp(uS.x*2.4,-1.,1.);
    float contre=max(0.,dot(normalize(vec2(uS.x,uS.z)),vec2(-.55,.83)));
    vec3 tb=cM*.36+cH*.50+cL*.30,tr=cG*(.30+contre*.8);
    vec3 fn=nuit*vec3(.105,.088,.062)+FL*.42;
    // une voile gonflée : un bord prend la lumière, le creux la garde, les laizes la strient
    float nx=clamp(xs/wl,-1.,1.);
    float ecl=.60+.34*nx*sx+.24*fv-.26*nx*nx;
    ecl*=1.-.22*smoothstep(.78,.96,fv)-.10*smoothstep(.34,.14,fv);
    ecl*=1.-.10*smoothstep(.36,.5,abs(fract(nx*2.5)-.5))*smoothstep(.03,.008,px);
    ecl*=1.-.10*smoothstep(px+.008,.0,abs(fv-.70)*yd)-.10*smoothstep(.07,.0,abs(m.x));
    vec3 vc=tb*(.10+1.22*ecl)+tr*(.45+.55*fv)*(1.-.35*nx*nx)+fn*(1.25-fv*.4);
    float ej=.62+.30*smoothstep(1.4,4.2,q.y)+.22*sx*smoothstep(-.6,1.2,q.x)-.22*smoothstep(px*2.+.01,0.,abs(f2))*step(f1,0.)-.18*smoothstep(px*2.+.01,0.,abs(f3))*step(f2,0.);
    vec3 vj=tb*(.26+1.02*ej)+tr*.62+fn*1.1;
    float eg=.52+.22*smoothstep(1.4,3.6,q.y)-.30*smoothstep(-4.75,-4.2,q.x);
    vec3 vg=tb*(.26+1.02*eg)+tr*.55+fn;
    vec3 bc=(cM*.13+cH*.09)+nuit*vec3(.022,.016,.010);
    // de l'arrière vers l'avant : étais, brigantine, mâts, voiles, vergues
    vec3 cs=bc;float as=ae;
    #define POSE(k,al) {float t=(al);cs=mix(cs*as,(k),t);as=max(as,t);if(as>0.)cs/=mix(as,1.,t);}
    POSE(vg,ag*.96)
    POSE(vec3(.26,.13,.055)*(amb*1.7+nuit*vec3(.22,.17,.10)),ac)
    POSE(bc,ab)
    POSE(vj,aj*.95)
    POSE(vc,av*.985)
    POSE(bc,ay)
    // le pavillon de la séance au grand mât, le pavillon national à la corne
    float souffle=.6+uMa.y;
    if(uPav.a>.01){
      vec2 pf=q-vec2(-2.50,5.32);float l=-pf.x;pf.y-=.055*souffle*l*sin(l*6.5-uT*5.)-.03*l;
      float hh=.155*(1.-.22*l);
      float dp=max(abs(pf.y)-hh,max(-l,l-1.25+.34*(1.-min(1.,abs(pf.y)/hh))));
      POSE(uPav.rgb*(amb*1.5+cG*.5+nuit*.42)*(.86+.22*sin(l*6.5-uT*5.+1.)),smoothstep(px,-px,dp)*uPav.a)
    }
    {
      vec2 pf=q-vec2(-5.40,3.52);float l=-pf.x;pf.y-=.04*souffle*l*sin(l*9.-uT*5.6)-.04*l;
      float dp=max(abs(pf.y)-.20,max(-l,l-.66));
      vec3 fr=l<.22?vec3(.012,.055,.30):l<.44?vec3(.78):vec3(.62,.022,.03);
      POSE(fr*(amb*1.3+cG*.4+nuit*.24)*(.85+.25*sin(l*9.-uT*5.6+1.)),smoothstep(px,-px,dp))
    }
    as*=1.-a;
    float ap=1.-net;
    c=mix(cs,c,a/max(a+as,.001));a=max(a,a+as*ap);
    vec2 l1=q-vec2(-2.48,5.55),l2=q-vec2(.95,1.62);
    float ge=(exp(-length(l1)*7.)+exp(-length(l2)*9.)*.8)*nuit*ap;
    c=c*a+vec3(1.,.8,.5)*ge*1.4;a=max(a,min(ge*1.3,.97));if(a>0.)c/=max(a,.001);
  }
#endif
  return vec4(c,min(a,1.));
}
vec4 bouee(vec2 q,float px){
#ifdef BOUEE

  if(abs(q.x)>1.6||q.y<-.35||q.y>2.6)return vec4(0);
  float t=.055*sin(uT*.9)+.03*sin(uT*1.37+1.)+uBal.x;q.y+=.03*sin(uT*.75);
  q=vec2(q.x*cos(t)-q.y*sin(t),q.x*sin(t)+q.y*cos(t));
  // le flotteur est un cylindre : ses bords se courbent, son dessus se voit un peu
  float nf=clamp(q.x/.57,-1.,1.),rond=sqrt(max(0.,1.-nf*nf));
  float fl=max(abs(q.x)-.57,max(q.y-(.285+.045*rond),-.12-q.y))*.96;
  float dessus=max(abs(q.x)-.555,abs(q.y-.285)-.045*rond);
  float ty=clamp((q.y-.3)/1.15,0.,1.);
  float w=mix(.36,.13,ty);
  float tr=max(abs(q.x)-w,max(.3-q.y,q.y-1.45));
  float cr=sdB(q-vec2(0,1.0),vec2(.2,.19))-.012;
  float la=min(sdB(q-vec2(0,1.60),vec2(.062,.10))-.03,min(sdB(q-vec2(0,1.47),vec2(.16,.012)),min(sdB(q-vec2(0,1.745),vec2(.085,.014)),sdB(q-vec2(0,1.84),vec2(.010,.09)))));
  float cx=(fract((q.y-.3)*2.6)-.5)*2.;float gr=min(abs(abs(q.x)-w)-.024,min(abs(fract((q.y-.3)*2.6)-.5)/2.6-.012,abs(abs(q.x)-abs(cx)*w)*.8-.009));
  gr=max(gr,tr);
  gr=min(gr,sdL(vec2(abs(q.x),q.y),vec2(.17,1.47),vec2(.17,1.62))-.007);
  float d=min(min(fl,cr),min(gr,la));
  float a=smoothstep(px,-px,d);
  float hw=fl<px?.57:cr<px?.21:w;float nx=clamp(q.x/hw,-1.,1.);
  float s=clamp(.24+.78*(nx*sign(uS.x)*.78+sqrt(1.-nx*nx*.92)*.46),0.,1.);
  float us=texture(uN,q*vec2(.9,.35)+.1).r,gn=texture(uN,q*vec2(2.7,1.9)).a;
  vec3 k=vec3(.50,.026,.016)*(.70+.40*us+.20*gn);
  if(fl<px){
    float yb=q.y-.045*rond+.045; // les bandes suivent la courbure
    k=mix(k,vec3(.66,.62,.54)*(.8+.3*us),smoothstep(.034+px,.034-px,abs(yb-.21)));
    // coulures de rouille, puis la ceinture d'algues à la flottaison
    k=mix(k,vec3(.16,.055,.018),smoothstep(.62,.86,texture(uN,vec2(q.x*1.7,.4)).r)*smoothstep(-.05,.18,yb)*.65);
    k=mix(k,vec3(.030,.042,.016)*(.6+.9*gn),smoothstep(.075+.05*us,.015,yb));
    k*=1.-.35*smoothstep(px+.006,0.,abs(yb-.285+.02));
    if(dessus<px)k=mix(k,vec3(.24,.05,.03),smoothstep(px,-px,dessus));
  }else if(cr<px){
    k*=1.-.30*smoothstep(px+.005,0.,abs(abs(q.y-1.)-.155))-.18*smoothstep(px+.004,0.,abs(abs(q.x)-.10));
  }
  vec3 lum=(cH*.7+cM*.4+cL*.25)*(.12+1.25*s*s)+cG*.4*s;
  lum+=FL*(.35+.6*s)+(cH+cG)*.35*smoothstep(.16,0.,abs(nx*sign(uS.x)-.62))*(fl<px||cr<px?1.:.3); // luisant humide
  float ph=fract(uT/4.);float on=smoothstep(0.,.06,ph)*smoothstep(.62,.5,ph);on=mix(.25,1.,on);
  vec3 c=k*(lum+uHp.w*(uDg*on*.75*exp(-max(1.5-q.y,0.)*1.5)+vec3(.10,.13,.18)));
  if(la<px){
    vec2 vl=(q-vec2(0,1.6))*vec2(11.,6.5);float co=exp(-dot(vl,vl));
    // la lentille de Fresnel et ses anneaux
    float an=.82+.30*cos((q.y-1.6)*150.)*smoothstep(.02,.006,px);
    c=abs(q.y-1.6)<.132&&abs(q.x)<.1?mix(uDg*.5*an,uDg*1.4+vec3(.9,.7,.6),co)*mix(.62,1.,on):vec3(.03,.04,.05)*(1.+lum);
  }
  float r=length(q-vec2(0,1.62));
  vec3 gl=uDg*on*(exp(-r*7.)*1.2+exp(-r*2.6)*.16)*(.35+.65*uHp.w);
  a=max(a,0.);
  c=c*a+gl;float g=max(max(gl.r,gl.g),gl.b);
  float na=max(a,clamp(g,0.,.9));
  return vec4(c/max(na,.001),na);

#else
  return vec4(0);
#endif
}
#ifdef TEMPETE
// la distance à l'œil d'un point posé sur l'eau à la hauteur y de l'écran
float auPied(float y){return 1.55/max(.004,sin(-uCam.y-atan(y*F)));}
#endif
// Le navire et la bouée, ou leur reflet : un seul calcul par pixel, selon qu'on est au-dessus de leur
// flottaison ou dessous. n : la pente de l'eau ici ; s : ce que l'eau profonde laisse voir du reflet.
void poser(vec2 q,vec2 n,float s,float loin,inout vec3 c){
#if defined(NAVIRE)||defined(BOUEE)
  float ond=.0025*sin(q.x*40.+uT*1.3)+.002*sin(q.x*90.-uT);
#ifdef TEMPETE
  // plus de reflet sur une mer hachée : une lame plus proche que la coque passe devant
  if(uBuoy.w>.01){
    vec4 b=bouee((q-uBuoy.xy)/uBuoy.z,1.3/uR.y/uBuoy.z);float d=auPied(uBuoy.y);
    c=mix(c,b.rgb,b.a*uBuoy.w*smoothstep(d*.80,d*.93,loin));
  }
  if(q.x<uShip.x+uShip.z*2.){
    vec2 z=(q-uShip.xy)/uShip.z;
    z=vec2(z.x,z.y+uBal.z)+(z.yx+vec2(0.,2.6))*vec2(-uBal.y,uBal.y)*(1.-uShip.w);
    vec4 b=navire(z,1.3/uR.y/uShip.z,uShip.w);float d=auPied(uShip.y),de=smoothstep(d*.80,d*.93,loin);
    c=mix(c,b.rgb,b.a*max(uShip.w,de*smoothstep(-.34,-.10,z.y))); // la mer lave le bas de la coque
    if(uShip.w<.5&&z.y<1.4&&z.y>-.5){ // la mer se brise contre lui : une gerbe à l'étrave, l'écume le long du bord
      float e=texture(uN,vec2(z.x*.34+uT*.05,z.y*.5-uT*.09)).r*.6+texture(uN,vec2(z.x*1.1+uT*.11,z.y*1.4-uT*.21)).a*.4;
      float bo=smoothstep(-5.7,-5.2,z.x)*smoothstep(.75,.2,z.x),ge=exp(-pow((z.x-.18)*1.5,2.))*(.55+.45*sin(uT*1.05));
      float ec=smoothstep(.40,.72,e+(.05+.10*bo+.75*ge)-abs(z.y-.02)*mix(2.6,.95,ge))*max(bo,ge);
      c=mix(c,cL*.85+cH*.45+vec3(.02,.026,.034)*uHp.w+FL*.45,ec*de*.85);
    }
  }
  return;
#endif
  if(uBuoy.w>.01){
    float db=uBuoy.y-q.y;bool sous=db>0.;
    vec2 k=sous?vec2(q.x+n.x*(.03+.16*db),uBuoy.y+db+n.y*(.03+.9*db)):q;
    vec4 b=bouee((k-uBuoy.xy)/uBuoy.z,(sous?.004+db*.06:1.3/uR.y)/uBuoy.z);
    c=mix(c,b.rgb*(sous?.85:1.),b.a*uBuoy.w*(sous?.7*exp(-db*2.)*s:1.));
  }
  float dz=uShip.y+ond*uShip.w-q.y;
  if(q.x<uShip.x+uShip.z*2.){
    bool sous=dz>0.;
    vec2 k=sous?vec2(q.x+n.x*(.02+.1*dz),uShip.y+dz+n.y*(.02+.6*dz)):q;
    vec2 z=(k-uShip.xy)/uShip.z;
    if(uBal.y!=0.&&uShip.w<1.)z=vec2(z.x,z.y+uBal.z)+(z.yx+vec2(0.,2.6))*vec2(-uBal.y,uBal.y)*(1.-uShip.w);
    vec4 b=navire(z,(sous?.004+dz*.06:1.3/uR.y)/uShip.z,uShip.w);
    c=mix(c,b.rgb*(sous?.8:1.),b.a*(sous?.72*exp(-dz*2.4/max(uShip.z*3.,.2))*s:1.));
  }
#else
  
#endif
}
vec3 voiles(vec2 a,vec3 c){
#ifdef DETAILS
 // trois voiliers sur l'horizon, qui font route
  for(int i=0;i<3;i++){
    float f=float(i),e=.0125-.003*f;
    vec2 q=(a-vec2(.47+f*.62+.05*sin(uT*.0045+f*2.),-.0012))/e;
    if(abs(q.x)>1.||q.y<-.2||q.y>1.6)continue;
    float s=mod(f,2.)*2.-1.,px=.9*F/uR.y/e;q.x*=s;q.x+=q.y*.05*sin(uT*.6+f);
    float d=min(sdT(q,vec2(.02,1.45),vec2(.60,.16),vec2(.02,.14)),sdT(q,vec2(-.05,1.28),vec2(-.05,.16),vec2(-.42,.16)));
    c=mix(c,(cL*.75+cH*.30+cG*.3)*(q.x>0.?1.:.82)+uHp.w*.02,smoothstep(px,-px,d)*.9);
    c=mix(c,cT*1.4,smoothstep(px,-px,sdB(q-vec2(.05,.04),vec2(.42-q.y*-.3,.045))));
    c+=vec3(1.,.8,.55)*uHp.w*exp(-length(q-vec2(0.,1.5))*7.)*.8;
  }
  return c;

#else
  return c;
#endif
}
vec3 phare(vec2 q,vec3 c){
#ifdef DETAILS
 // le phare d'Ouistreham, loin derrière
  float w=mix(.0052,.0036,clamp(q.y/.07,0.,1.));
  float a=smoothstep(1.2/uR.y,0.,abs(q.x)-w)*step(0.,q.y)*step(q.y,.066);
  vec3 k=mix(vec3(.8),vec3(.6,.07,.04),step(.043,q.y));
  c=mix(c,k*(cM*.6+cH*.5+uHp.w*.07),a);
  float ph=fract(uT/4.);float on=smoothstep(0.,.1,ph)*smoothstep(.78,.66,ph);
  float r=length(q-vec2(0,.066));
  c+=vec3(1.,.78,.45)*uHp.w*(exp(-r*210.)*2.+exp(-r*34.)*.3)*mix(.12,1.,on);
  return c;

#else
  return c;
#endif
}
// Le sillage de la main et les ronds qu'elle fait : la pente qu'ils donnent à l'eau ; rend le flanc
// éclairé des vagues (-1 à 1) et l'eau remuée (0 à 1).
// de : le regard vers l'eau ; rasant, une vague s'y écraserait en un trait : on lui rend de la profondeur
vec2 remous(vec2 w,float de,inout vec2 n){
#ifdef DETAILS

  vec2 ra=vec2(1.,clamp(de*5.,.17,1.));float lo=1.+max(0.,-log2(de*8.));
  float mg=0.,mi=0.,pr=1e8,l=0.,f=0.;vec2 pe=vec2(0),v0=vec2(1,0);
  for(int i=1;i<uNb.x;i++){ // le tronçon le plus proche, compté en largeurs, fait foi
    vec4 a=uSi[i-1],b=uSi[i];
    vec2 u=(b.xy-a.xy)*ra,v=(w-a.xy)*ra;
    float k=clamp(dot(v,u)/max(dot(u,u),1e-5),0.,1.);
    v-=u*k;vec3 m=vec3(v,mix(a.z,b.z,k));
    float d=dot(v,v)/(m.z*m.z+1e-6)+(min(a.w,b.w)<=0.?1e9:0.);
    if(d<pr){pr=d;v0=m.xy;l=m.z;f=mix(a.w,b.w,k);}
  }
  pr=length(v0)+(pr>1e8?1e4:0.);
  float g0=textureLod(uN,w*.33,lo).a,x=(pr-l*(.86+.28*g0))/(l*.22+.012);
  mg=f*exp(-x*x)*(.35+1.1*g0);pe=v0/max(pr,1e-4)*(-x*1.7+.35)*mg;
  mi=f*smoothstep(l,l*.2,pr)*smoothstep(.42,.80,textureLod(uN,w*.21+uT*.02,lo).a);
  for(int i=0;i<uNb.y;i++){
    vec4 a=uRo[i];vec2 v=(w-a.xy)*ra;float d=length(v),e=uVa[i],x=(d-a.z)/e,g=a.w*exp(-x*x*.16)*min(1.,d/e),h=cos(x*2.1);
    pe+=v/max(d,1e-4)*h*g;mg=max(mg,g*(.5+.5*h));
  }
  n+=pe*mix(.75,.34,ra.y)+(textureLod(uN,w*.9+uT*.05,lo).gb-.5)*mi*.55;
  return vec2(clamp(-pe.y*1.2+pe.x*.5*sign(uS.x),-1.,1.),min(1.,mg*.7+mi*.45));

#else
  return vec2(0);
#endif
}
vec3 mer(vec3 d,vec2 p,float yh,out vec2 n,out float su){
  float t=1.55/max(-d.y,.0015);
  vec2 w=d.xz/length(d.xz)*t*sqrt(1.-d.y*d.y)+vec2(uP.x*3.,0.);
  float A=uA.z;
  n=(texture(uN,w*.0135+vec2(uT*.0036,uT*.0021)).gb-.5)*.62*A
        +(texture(uN,w*.043+vec2(-uT*.0055,uT*.0085)).gb-.5)*.8*A
        +(texture(uN,w*.127+vec2(uT*.016,uT*.013)).gb-.5)*.55
        +(texture(uN,w*.39+vec2(-uT*.03,uT*.036)).gb-.5)*.3;
  float loin=smoothstep(4.,120.,t);
  n*=mix(.62,.42,loin);
  if(uMt.x>.01)n+=(texture(uN,w*1.7+vec2(uT*.9,-uT*.7)).gb-.5)*uMt.x*.9*(1.-loin*.7); // la pluie pique l'eau
  vec2 rem=vec2(0);
  if(uNb.x+uNb.y>0)rem=remous(w,-d.y,n)*smoothstep(.010,.030,-d.y);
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
  float dep=-d.y;c+=uSc*gl*uLune.z*smoothstep(.0015,.009,dep); // sans pointillés au ras de l'horizon
  float az0=atan(d.x,d.z);
  // à marée basse, les bancs découvrent : du sable mouillé, qui tient encore le ciel
#ifdef DETAILS
  if(uMa.x<.75&&dep<.12&&uP.y>-.3){
    float la=az0-.74,lb=az0-1.95,lt=log(t);
    float ou=exp(-la*la*8.)+exp(-lb*lb*5.)*.8;
    float re=texture(uN,vec2(az0*.34+.13,lt*.62)).r*.62+texture(uN,vec2(az0*1.3+.4,lt*1.9)).r*.38;
    float mon=re*ou*smoothstep(.006,.022,dep)*smoothstep(.115,.05,dep)-mix(.27,.60,uMa.x/.75);
    if(mon>-.03){
      float sa=smoothstep(0.,.012,mon),ri=texture(uN,vec2(w.x*.5,w.y*2.2)).a;
      vec3 lit=ciel(normalize(vec3(d.x+n.x*.12,dep*1.5+.07+n.y*.1,d.z)));
      vec3 sec=vec3(.27,.205,.135)*(cH*.62+cM*.45+cL*.22+cG*.25+uHp.w*vec3(.03,.04,.055))*(.80+.4*ri);
      vec3 sb=mix(lit*.62,sec,.35+.55*smoothstep(.01,.12,mon+(ri-.5)*.05));
      c=mix(c,sb,sa*.94);
      // l'ourlet d'écume
      float ec=smoothstep(.013,0.,abs(mon+.003+.005*sin(uT*.7+az0*30.)))*(.4+.6*texture(uN,vec2(az0*9.,uT*.02)).a);
      c=mix(c,cL*.7+cH*.35+uHp.w*.03,ec*.55);
    }
  }
#endif
  // reflets des feux
  float az=az0+n.x*.03;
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
  // la lumière de l'objectif, sous la surface
  vec2 g=(p-uGoal.xy)*vec2(.55,1.)+n*.05;
  c=min(c,vec3(1.3));
  float fd=smoothstep(.035,.175,yh-p.y)*uGoal.z*2.94*.93;su=1.-fd;
  c=mix(c,(cW*.40+cM*.012)*(1.+n.y*1.7+n.x*.8),fd);
  // le passage de la main se lit partout, même là où l'eau s'assombrit ; la nuit elle luit : la mer de feu des soirs d'été
  if(rem.y>0.){
    vec3 cl=cH*.42+cL*.16+cG*.35;
    c=c*(1.+.55*min(rem.x,0.))+cl*max(rem.x,0.)*mix(.55,.32,uHp.w)+(vec3(.016,.22,.27)*uHp.w+cl*.10)*rem.y;
  }
  vec2 co=p-uGoal.xy+n*.010;
  c+=vec3(1.,.60,.22)*uGoal.z*uMa.z*(.94+.06*sin(uT*.8))*(exp(-dot(co,co)*1500.)*5.+exp(-dot(g,g)*70.)*1.25+exp(-dot(g,g)*13.)*.20);
  c=mix(c,cH+cG*.2*pow(max(dot(normalize(vec3(d.x,0,d.z)),normalize(vec3(uS.x,0,uS.z))),0.),6.),smoothstep(.026,0.,-d.y)*.82);
  return c;
}
vec3 cimes(vec3 d,vec3 c){
#ifdef HAUT
 // cumulus à l'horizon
  float az=atan(d.x,d.z);
  for(int k=0;k<2;k++){
    float f=float(k),e=d.y-(-.012-.012*f);vec2 u=vec2(az*(.9+f*.5)+uT*.0006*(1.+f)+f*.37,e*1.5);
    float b=texture(uN,vec2(u.x*.55,.2+f*.3)).r,t=(.05+.10*smoothstep(.35,.8,b))*(1.-.35*f);
#ifdef TEMPETE
    t*=1.75;
#endif
    float bo=texture(uN,u*vec2(1.6,1.9)).r*.65+texture(uN,u*vec2(4.6,5.)+.2).r*.35;
    float dd=t*(.45+1.05*bo)-e;float a=smoothstep(0.,.012,dd);
    float n2=texture(uN,u*vec2(1.6,1.9)+vec2(sign(uS.x)*.022,.03)).r*.65+texture(uN,u*vec2(4.6,5.)+.2+vec2(sign(uS.x)*.03,.04)).r*.35;
    float l=clamp((bo-n2)*3.4+.42+.45*(e/t),0.,1.);
    float s=max(dot(d,uS),0.);
    vec3 q=mix(cS*.8+cM*.12,cL*1.05,l)+cG*pow(s,6.)*(.25+.9*smoothstep(.03,0.,dd));
#ifdef TEMPETE
    q*=mix(vec3(.46,.50,.60),vec3(.86,.88,.92),l);
    float fz=az-uFo.x;q+=FL*exp(-fz*fz*(9.+14.*f))*(.25+.9*(1.-l))*1.3; // les tours s'allument du dedans
#endif
    q=mix(q,cH,.42-.22*f);
    c=mix(c,q,a*smoothstep(-.03,.01,e)*.96);
  }
  return c;

#else
  return c;
#endif
}
vec3 merNuages(vec3 d){
#ifdef HAUT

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
#ifdef TEMPETE
  // vue d'en haut, la tempête est une mer d'ardoise où la foudre s'allume, dans l'épaisseur
  c*=mix(vec3(.40,.45,.56),vec3(.66,.70,.78),l);
  vec2 fo=vec2(atan(d.x,d.z)-uFo.x,(-d.y-.07)*2.6);float ec=exp(-dot(fo,fo)*11.);
  c+=FL*(ec*(.16+2.2*smoothstep(.34,.66,n)*(.45+.55*l))+exp(-dot(fo,fo)*160.)*.9);
#endif
  return mix(c,mix(cH,cL,.25)+cG*.3*pow(s,4.),smoothstep(.11,.0,-d.y)*.7+smoothstep(.03,.004,-d.y)*.3);

#else
  return mix(cS,cL,.55);
#endif
}
// une lumière bornée à m : ce qu'elle perd en clarté, elle le gagne en couleur, comme en descendant dans l'eau
vec3 plafond(vec3 c,float m){
  float l=dot(c,vec3(.2126,.7152,.0722)),k=m/(m+l);
  return max(mix(vec3(l),c,1.+.9*(1.-k)),0.)*k;
}
// Une poignée de bulles par appui : les grosses montent vite et s'aplatissent, toutes ondulent, et crèvent à la surface.
vec3 bulles(vec2 p,float v,vec3 c){
#ifdef DETAILS

  vec2 gl=p-uGoal.xy;
  vec3 l=cH*.30+cM*.12+vec3(.03,.10,.13)+vec3(1.,.60,.23)*uGoal.w*exp(-dot(gl,gl)*16.)*.8;
  float s=0.;
  for(int i=0;i<uNb.z*11;i++){
    vec4 b=uBu[i/11];vec2 z=p-b.xy;
    if(abs(z.x)<.16&&z.y>-.05&&z.y<b.z*.34+.06){
      vec4 h=fract(sin(vec4(1.,2.3,3.7,5.1)*(float(i%11)*1.7+b.w))*vec4(437.58,281.3,619.7,353.9));
      float a=max(b.z-h.x*h.x*.75,0.),r=.0032+.0105*h.y*h.y*h.y*(1.+a*.12);
      vec2 q=z-vec2((h.z-.5)*.05*(1.+a)+.0065*sin(a*(5.5+2.*h.x)+h.w*6.),a*(.115+.19*sqrt(h.y))-.004);
      q.y*=1.+h.y*.45;q/=r;float d=length(q),px=1.2/uR.y/r;
      vec2 k=q-vec2(-.35,.42);
      s+=smoothstep(1.+px,1.-px,d)*smoothstep(0.,.18,a)*smoothstep(5.8,4.6,b.z)*(smoothstep(.45,.98,d)*(.35+.45*smoothstep(-.6,1.,q.y))+.05+exp(-dot(k,k)*14.)*1.1);
    }
  }
  return c+l*s*smoothstep(.004,.03,v);

#else
  return c;
#endif
}
vec3 fond(vec2 p,float v){
#ifdef FOND

  // v : distance sous la surface
  // L'encre claire doit se lire en plein midi : sous la crête, l'eau et les rayons ont chacun leur plafond. L'eau
  // fonce plus que les rayons, qui s'en détachent toujours ; la crête, elle, garde son éclat.
  float crete=smoothstep(.11,.03,uYl-p.y);
  vec3 jour=vec3(.003,.044,.088)*(.25+1.1*dot(cW,vec3(.3,.8,.9))*8.)+cW*.35;
  float pr=clamp(v*.72,0.,1.);
  vec3 c=mix(jour*1.3+cH*.06+cM*.05,jour*.07+vec3(.0004,.005,.011),pow(pr,.42));
  c=plafond(c,mix(.04,.3,crete));
  float lx=uS.x*.5;
  vec2 k=p-vec2(lx,uYl+.42);
  float an=atan(k.x,-k.y);
  float r=textureLod(uN,vec2(an*.32+uT*.0025,uT*.003+v*.04),2.).r*textureLod(uN,vec2(an*.8-uT*.004,.3+uT*.003+v*.05),2.).r;
  c+=plafond((cG*.7+cH*.45+cM*.3+FL*.9)*exp(-v*vec3(7.,2.9,2.3))*.62,mix(.11,1.,crete))*smoothstep(.16,.5,r);
#ifdef TEMPETE
  // là-haut, la mer se bat : l'air brassé descend en nuées, et chaque éclair les allume
  float nu=textureLod(uN,vec2(p.x*.55+uT*.012,v*.8-uT*.022),1.).r*.6+texture(uN,vec2(p.x*1.7-uT*.02,v*2.3-uT*.05)).r*.4;
  c+=plafond((cH*.8+cM*.4+FL*1.3)*vec3(.35,.85,.9)*exp(-v*7.),mix(.09,.6,crete))*smoothstep(.42,.72,nu)*.8;
  c+=FL*vec3(.010,.036,.046)*exp(-v*1.6);
#endif
  // la surface vue d'en dessous
  float z=.05/(v+.035);
  vec2 su=vec2(p.x*z*1.1,z*.7)+uT*.012;
  float ca=pow(1.-abs(texture(uN,su*.35).r-texture(uN,su*.41+.4).r)*3.4,6.);
  c+=plafond((cH*.9+cG*.6+cM*.3+FL*1.6)*exp(-v*vec3(16.,11.,9.))*.8,mix(.02,2.5,crete))*max(ca,0.);
  // neige marine : ce qui flotte s'écarte de la main, puis revient
  vec2 hm=p-uMain.xy;float ec=uMain.w*exp(-dot(hm,hm)*52.),st=1.-.86*ec;
  vec2 pm=uMain.w>0.?uMain.xy+hm*st:p;
  for(int i=0;i<3;i++){
    float f=float(i);vec2 u=pm*(7.+f*6.)+vec2(sin(uT*.05+f)*.6,uT*(.035+.02*f))+f*9.+vec2(uP.x*2.,uP.y*(3.+f*2.));
    vec2 g=floor(u);float h=h1(g);
    vec2 q=fract(u)-.5-(vec2(h1(g+3.),h1(g+7.))-.5)*.7;
    c+=(cH*vec3(.2,.4,.45)+vec3(.04,.08,.09)+vec3(.05,.30,.36)*ec)*step(.78,h)*smoothstep(.04+.03*f,0.,length(q)/st)*(.3+.4*h)*exp(-v*.7*(1.-ec));
  }
  // l'objectif : une lampe à rejoindre
  vec2 g=p-uGoal.xy;float r2=length(g);
  float ph=.94+.06*sin(uT*.8);
  // le socle de la lanterne fait de l'ombre : la date écrite dessous se lit
  ph*=1.-.7*smoothstep(.03,.075,-g.y)*smoothstep(1.,.35,abs(g.x)/max(-g.y,.01));
  if(uNb.z>0)c=bulles(p,v,c);
  c+=vec3(1.,.60,.23)*uGoal.w*ph*(exp(-r2*6.)*.13+exp(-r2*18.)*.55+.0016/(r2*r2+.0011));
  return c;

#else
  return mix(cW*.35,vec3(.0004,.005,.011),clamp(v*1.4,0.,1.));
#endif
}
//@TEMPETE
// La pluie et la neige passent devant tout, sur trois profondeurs.
vec3 averse(vec2 p,vec3 c){
#ifdef DETAILS

  for(int i=0;i<3;i++){
    float f=float(i);vec2 u=p;u.x+=u.y*(.05+uMa.y*.22);
    u*=vec2(30.+f*22.,1.7+f*.9);
    float col=floor(u.x),dec=h1(vec2(col,f+3.));
    u.y+=uT*(5.2-f*.7)+dec*13.;
    float h=h1(vec2(col,floor(u.y)+f*41.)),x=abs(fract(u.x)-.5-(dec-.5)*.7),y=fract(u.y);
    float s=smoothstep(.055+.02*f,.0,x)*smoothstep(0.,.25,y)*smoothstep(.62,.25,y)*step(1.-uMt.x*(.42-.06*f),h);
    c+=(cH*.42+cL*.34+cG*.15+vec3(.035,.045,.055)*uHp.w)*s*(.34-.07*f);
  }
  return c;

#else
  return c;
#endif
}
vec3 flocons(vec2 p,vec3 c){
#ifdef DETAILS

  for(int i=0;i<3;i++){
    float f=float(i);vec2 u=p*(6.+f*5.);
    u+=vec2(uT*(.25+uMa.y*1.4)+sin(uT*.6+f*2.+u.y*.7)*.35,uT*(.85-.12*f)+f*7.);
    vec2 g=floor(u);float h=h1(g+f*19.);vec2 q=fract(u)-.5-(vec2(h1(g+3.),h1(g+7.))-.5)*.6;
    c=mix(c,cL*.85+cH*.2+vec3(.10,.12,.15)*uHp.w,smoothstep(.085-.012*f,.02,length(q))*step(1.-uMt.y*.62,h)*(.85-.18*f));
  }
  return c;

#else
  return c;
#endif
}
// La brume : d'autant plus épaisse qu'on regarde loin ; à nos pieds l'eau reste sombre. De près, elle est derrière la coque.
vec3 brume(vec3 c,float v,float k,float haut){
  return uMt.z*k>.01?mix(c,cH*.82+cS*.14,uMt.z*k*.90*exp(-(v<0.?v*-7.5:v*mix(6.5,2.3,uMt.z)))*(1.-haut*.7)):c;
}
void main(){
  vec2 p=(gl_FragCoord.xy-.5*uR)/uR.y;
  float yh=-tan(uCam.y)/F;
  float cr=cos(uCam.z),sr=sin(uCam.z);
  vec2 q=mat2(cr,sr,-sr,cr)*p;
  // la lune du ciel, ou celle des pages du soir : jamais les deux
  bool soir=uNu.w>.5;
  vec2 ll=soir?(p-uNu.xy)/uNu.z:(q-uAs.xy)/max(uAs.z,.001);
  vec3 dc=vec3(0),lu=dot(ll,ll)<1.3&&(soir||uLune.y>.5)?lune(ll,length(ll)):dc;
  float yl=uYl+.012*sin(p.x*7.+uT*1.7)+.007*sin(p.x*15.-uT*2.3)+.02*sin(p.x*2.3+uT*.9);
#ifdef TEMPETE
  yl+=uHo.w*(.022*sin(p.x*3.1-uT*1.25)+.012*sin(p.x*8.3+uT*2.1)); // vue d'en dessous, la surface est démontée
#endif
  vec3 c;
#ifdef SEUL_FOND
  c=fond(p,max(yl-p.y,0.));vec3 d=vec3(0,0,1);
#else
  if(p.y<yl&&uYl>-.6)c=fond(p,yl-p.y);
  else{
    vec3 d=normalize(vec3(q*F,1.));
    float cp=cos(uCam.y),sp=sin(uCam.y);
    d.yz=vec2(d.y*cp+d.z*sp,d.z*cp-d.y*sp);
    float cy=cos(uCam.x),sy=sin(uCam.x);
    d.xz=vec2(d.x*cy+d.z*sy,d.z*cy-d.x*sy);
    dc=d;
    float haut=smoothstep(.46,.54,uP.y),su=1.;vec2 pn=vec2(0);
#ifdef TEMPETE
    if(haut<.5){
      float loin;c=gros_temps(d,q,yh,loin);
      if(uP.y<.6)poser(q,pn,su,loin,c);
      c+=faisceau(d,loin);
    }
#ifdef HAUT
    else
#endif
#endif
#if !defined(TEMPETE)||defined(HAUT)
    {
    if(d.y>0.){
      c=ciel(d);
      vec4 n=nuages(d);n.a*=1.-haut*.86*smoothstep(.0,.25,d.y+.1);
      c+=etoiles(d)*uA.x*(1.-n.a)*smoothstep(.02,.2,d.y)*(1.+haut*.9);
      astre(q,lu,c,(1.-n.a*.8)*smoothstep(.5,0.,uNu.w));
      c=mix(c,n.rgb,n.a);
      if(haut>.5)c=cimes(d,c);
      if(uLune.w>.01)anneau(q,c);
#ifndef TEMPETE
      if(haut<.5){
        float az=atan(d.x,d.z),hc=cote(az);
        float a=smoothstep(hc+.0012,hc-.0004,d.y);
        c=mix(c,cT,a);
        c+=vec3(1.,.66,.32)*uHp.w*lampes(az,.13)*smoothstep(.0032,0.,abs(d.y-.0045))*1.5;
        if(d.y<.024&&az>.4)c=voiles(vec2(az,d.y),c);
        float la=az+.43;if(abs(la)<.12)c=phare(vec2(la/F,d.y/F-.008),c);
      }
#endif
    }
#ifdef TEMPETE
    else c=merNuages(d);
    }
#else
    else c=haut>.5?merNuages(d):mer(d,q,yh,pn,su);
    c=brume(c,p.y-yh,uShip.w,haut);
    if(uP.y<.6)poser(q,pn,su,1e4,c);
    }
#endif
#endif
    float br=exp(-pow((uP.y-.48)*6.5,2.));
    c=mix(c,mix(cS,cL,.55+.3*(texture(uN,p*.25+uP.y).r-.5)*2.),br*.93);
    if(uMt.w>.002)c+=(vec3(.45,.52,.70)*(.35+.65*texture(uN,p*.3+uT*.01).r)+cL*.3)*uMt.w*smoothstep(-.25,.25,p.y-yh); // éclair
    c=brume(c,p.y-yh,1.-uShip.w,haut);
#ifdef TEMPETE
    if(uMt.x>.01)c=grains(p,c);
#else
    if(uMt.x>.01)c=averse(p,c);
#endif
    if(uMt.y>.01)c=flocons(p,c);
    if(uYl>-.6)c+=(cH+cG)*.5*exp(-(p.y-yl)*160.);
  }
#endif
  // filtre dégradé de photographe : il retire de la lumière, jamais de la couleur, et laisse sa lueur à l'horizon
  float nd=(mix(uNd.z*smoothstep(-.135,-.09,p.y),uNd.x,smoothstep(.06,.36,p.y))+uNd.y*(1.-smoothstep(-.38,-.20,p.y)))*step(uYl,-.6);
#ifdef TEMPETE
  const float VIF=.3; // la tempête garde ses gris : seule la trouée est en feu
#else
  const float VIF=.75;
#endif
  c=max(mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.+nd*step(-.13,p.y)*VIF),0.)*(1.-nd);
  // là où un texte est écrit, la lumière a un plafond sous l'encre claire, un plancher sous l'encre sombre
  if(uNo>0){
    float l=dot(c,vec3(.2126,.7152,.0722)),a=0.,b=0.;
    for(int i=0;i<uNo;i++){vec2 v=max(abs(p-uOm[i].xy)-uOm[i].zw,0.);float w=uOf[i]*exp(-dot(v*v,vec2(75.,170.)));if(w>0.)a+=w-a*w;else b-=w+b*w;} // sans bord ni pli : deux ombres se fondent
    float t=a-b;a-=a*smoothstep(-.1,.15,-t);b-=b*smoothstep(-.1,.15,t); // deux encres voisines : chacune chez soi
    float n=l*.15/(l+.15),s=l>.38?l:.25+.13*exp((l-.38)/.13);
    c*=mix(mix(1.,n/max(l,1e-4),a),s/max(l,1e-4),b);
  }
  // les pages denses se posent sur une eau de nuit : le monde reste derrière, assourdi
  c=mix(c,c*.13+vec3(.0035,.024,.038)*(1.+.5*(textureLod(uN,p*.4+uT*.002,2.).r-.5)),uVoile);
  // et sous un plafond de lumière, dans le bleu du soir : l'encre claire s'y lit à toute heure, même devant le soleil
  float dv=smoothstep(.1,.6,uVoile),lv=dot(c,vec3(.2126,.7152,.0722)),jr=smoothstep(.01,.08,lv);
  float lp=mix(lv,.155*lv/(lv+.13),jr*dv);
  vec3 bl=vec3(.40,1.02,1.85)*lp;
  c=mix(c*(lp/max(lv,.0001)),bl,dv*jr*.62);
  // sur les pages du soir, le voile est une nuit : ses étoiles, et la lune du moment
  if(uNu.w>.003){
    float e=max(dc.y,0.);
    vec3 nu=mix(vec3(.020,.052,.088),vec3(.0045,.0125,.036),smoothstep(-.05,.55,e))+c*.15;
    vec2 l=(p-uNu.xy)/uNu.z,hm=p-uMain.xy;float q=length(l),px=1.3/uR.y/uNu.z;
    if(dc.y>0.)nu+=etoiles(dc)*smoothstep(.03,.30,e)*(.36+.9*uMain.z*exp(-dot(hm,hm)*22.))*smoothstep(1.,2.4,q);
    vec3 cl=vec3(.62,.72,.90)*uNe;
    nu+=cl*(exp(-max(q-1.,0.)*1.5)*.10+exp(-max(q-1.,0.)*.42)*.055);
    nu=mix(nu,lu*uNe*vec3(1.,.97,.92),smoothstep(1.+px,1.-px,q)*smoothstep(.5,1.,uNu.w));
    c=mix(c,nu,uNu.w);
  }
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
