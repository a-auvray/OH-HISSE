// La tempête : tout ce que monde.frag ne sait pas faire. Collé à sa place par dessins.ts, avec TEMPETE levé.
// Repères : la mer est un vrai relief (quatre houles et leur clapot) parcouru par le regard ; le plafond de nuages
// est une nappe basse, percée d'une trouée du côté du soleil ou de la lune ; la foudre a un azimut et une graine.
float zig(float x,float g){float i=floor(x);return mix(h1(vec2(i,g)),h1(vec2(i+1.,g)),x-i)-.5;}
float trajet(float y,float g){return zig(y*9.,g)*.105+zig(y*24.,g+3.)*.046+zig(y*61.,g+7.)*.020+zig(y*163.,g+11.)*.0075;}
// Un éclair ramifié, dans le plan (azimut, hauteur) : le trait, puis sa lueur. px : la taille d'un pixel.
vec2 eclair(vec2 a,float px){
  float g=uFo.y,y=a.y,h=.30;
  if(uFo.z<.004||y>h+.02||y<-.004||abs(a.x-uFo.x)>.55)return vec2(0);
  float x=a.x-uFo.x-trajet(y,g)+trajet(h,g),d=abs(x);
  float t=smoothstep(px*1.15,px*.15,d-.0009*(.35+y/h)),l=exp(-d*150.)*1.1+exp(-d*34.)*.30+exp(-d*11.)*.10;
  for(int i=0;i<5;i++){
    float f=float(i),y0=h*(.90-.155*f-.07*h1(vec2(g,f))),s=(h1(vec2(g+2.,f))>.5?1.:-1.),lo=.07+.10*h1(vec2(g+5.,f));
    float k=(y0-y)/lo;if(k<0.||k>1.)continue;
    float pe=.45+.75*h1(vec2(g+9.,f)),b=a.x-uFo.x-trajet(y0,g)+trajet(h,g)-s*(y0-y)*pe-(zig(y*31.,g+f*5.)*.030+zig(y*77.,g+f*3.)*.013+zig(y*190.,g+f*7.)*.006)*min(1.,k*5.);
    d=abs(b)/sqrt(1.+pe*pe);
    t=max(t,smoothstep(px*1.05,px*.1,d-.0004*(1.-k))*(1.-k)*.62);l+=exp(-d*190.)*(1.-k)*.40;
  }
  return vec2(t,l*smoothstep(-.01,.02,y))*smoothstep(h+.018,h-.075,y); // il sort du nuage, sans arête
}
// Le plafond. fin : 1 pour le ciel qu'on regarde, 0 pour son reflet dans l'eau.
// La trouée : où le soleil ou la lune déchire les nuages ; toute la lumière du tableau vient de là.
vec2 trouee(){return vec2(clamp(atan(uS.x,uS.z),-.60,.60),clamp(uS.y,.115,.30));}
vec3 plafond_bas(vec3 d,float fin){
  float e=max(d.y,0.),az=atan(d.x,d.z);
  vec2 u=d.xz/(e+.15)*.135,v=vec2(uT*.0085,-uT*.0036),g=vec2(az,e)-trouee();
  float a=textureLod(uN,u*.36+v*.55,0.).r,b=texture(uN,u*.92+v+a*.35).r,n=a*.55+b*.45;
  // le ventre des nuages : des rouleaux, éclairés du côté de la trouée
  vec2 so=normalize(vec2(-g.x,.35))*.045;
  float n2=texture(uN,(u+so)*.36+v*.55).r*.55+texture(uN,(u+so)*.92+v+a*.35).r*.45;
  float c=0.;if(fin>0.){c=texture(uN,u*2.6+v*1.9+b*.30).r*.7+texture(uN,u*6.3+v*3.1+b*.4).r*.3;n+=(c-.5)*.26;}
  float l=clamp((n2-n)*6.4+.34+(c-.5)*.7,0.,1.);
  float pres=exp(-dot(g*vec2(1.5,3.4),g*vec2(1.5,3.4))); // la part de lumière qui arrive jusqu'ici
  vec3 k=mix(cS,cL,l*l*(3.-2.*l)*(.20+.78*pres));
  k*=.42+.72*smoothstep(.80,.25,n);
  // la trouée, déchirée, et ses bords d'argent
  vec2 h=g*vec2(3.1,11.);float ou=exp(-dot(h,h)),tr=fin>0.?smoothstep(.48,.92,ou*.95+(.52-n)*2.6):ou*.7; // dans l'eau, une lueur sans bord
  k+=cG*(pres*(.04+.34*l*l)+ou*.10);
  k+=cG*smoothstep(.0,.5,tr)*smoothstep(1.,.5,tr)*.42*fin;
  // en plein midi la trouée serait un trou blanc : son éclat est retenu, sa matière reste
  float eg=min(1.,.62/max(dot(cG,vec3(.2126,.7152,.0722)),.01));
  k=mix(k,(cG*(.62+1.25*ou)+cH*.2)*eg*(.45+1.1*mix(.5,c,fin)),tr);
  // au loin, des rideaux de pluie descendent jusqu'à l'eau ; sous la trouée, ils prennent la lumière
  float x=az+e*.42,p=textureLod(uN,vec2(x*.62+uT*.0035,.19),0.).r*.7+textureLod(uN,vec2(x*2.3+uT*.006,.57),0.).r*.3;
  float ho=exp(-e*9.5),ri=exp(-g.x*g.x*7.);
  k=mix(k,cH*(.42+.70*smoothstep(.68,.34,p)),ho*.88);
  if(fin>0.){
    float r=textureLod(uN,vec2((g.x+e*.42)/(.40-g.y*1.1)*.60,.41+uT*.0016),1.).r;
    k+=cG*ri*smoothstep(.03,-.05,g.y)*(.07+.62*smoothstep(.42,.74,r))*eg;
  }else k+=cG*ri*ho*.22;
  // la foudre s'allume dans l'épaisseur : le relief du nuage se voit en transparence
  vec2 f=vec2(az-uFo.x,e-.30)*vec2(1.25,2.6);
  return k+FL*(exp(-dot(f,f)*2.6)*(.06+1.05*smoothstep(.72,.30,n)*(.4+.6*l))+.055*(.4+l));
}
// --- la mer : des lames en plans, de la plus proche à la plus lointaine (houle.ts : mêmes nombres, même profil)
const vec3 LA[9]=vec3[](vec3(6.5,.72,13.),vec3(11.,.70,19.),vec3(20.,.55,27.),vec3(37.,.10,37.),vec3(62.,0.,56.),vec3(105.,0.,78.),vec3(180.,0.,104.),vec3(330.,0.,150.),vec3(640.,0.,190.));
float cime(float p){float s=sin((p-.5*(1.-cos(p)))*.5);return 1.25-2.*sqrt(s*s+.012);}
float profil(int k,float s){
  float w=6.28319/LA[k].z;vec4 h=uOn[k];
  return LA[k].y+h.w*(cime(w*s+h.x)+.34*cime(w*s*2.6247+h.y)+.30*cime(w*s*1.7544+h.z));
}
vec3 retenir(vec3 c,float m){float l=dot(c,vec3(.2126,.7152,.0722));return l<.13?c:c*(.13+m*(1.-exp((.13-l)/m)))/l;}
float vers(float az){float a=(az-trouee().x)*1.5;return exp(-a*a);}
// La dentelle d'écume : des mailles étirées. Rend la distance au bord de la maille (0 : sur le fil).
float mailles(vec2 u){
  vec2 i=floor(u),f=fract(u);float a=9.,b=9.;
  for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){
    vec2 g=vec2(x,y);float r=h1(i+g);vec2 q=g+vec2(r,fract(r*57.31))-f;float d=dot(q,q);
    if(d<a){b=a;a=d;}else if(d<b)b=d;
  }
  return sqrt(b)-sqrt(a);
}
// Une lame, à v mètres sous sa crête. s : le long de la lame ; pe : sa pente ; hr : sa hauteur ici ; px : un pixel.
vec3 lame(int k,vec3 d,float s,float v,float az,float pe,float hr,float px,float le,vec2 rem){
  float A=uOn[k].w,w=6.28319/LA[k].z,fk=float(k),loin=smoothstep(1.,7.,fk),ve=vers(az);
  float u=v/(A+.35);                          // sous la crête : 0 en haut, 1 et plus au pied
  // où en est-on du déferlement : la crête la plus proche, et ce qu'elle a laissé derrière elle
  float ph=w*s+uOn[k].x,id=floor(ph/6.28319+.5),pa=ph-u*.55+(texture(uN,vec2(s*.05/A,u*.21+fk*.3)).r-.5)*2.4,ap=fract(pa/6.28319)*6.28319;
  float br=smoothstep(.25,.75,h1(vec2(id,fk*7.+1.)))*.75+.25,bp=(smoothstep(.25,.75,h1(vec2(floor(pa/6.28319),fk*7.+1.)))*.75+.25)*smoothstep(0.,.55,ap);
  float haut=smoothstep(.15,1.05,hr);
  float eg=2.6/(A+.35);                       // la maille du dessin suit la taille de la lame
  vec2 m=vec2(s*eg,v*eg-uT*.13*sqrt(eg));      // l'écume glisse sur le dos
  m.x+=.55*sin(m.y*.9+s*eg*.35)+m.y*.45;
  vec2 n=(texture(uN,m*vec2(.052,.090)+vec2(uT*.006,-uT*.012)).gb-.5)*1.25+(texture(uN,m*vec2(.17,.27)+vec2(uT*.017,-uT*.02)).gb-.5)*.70+(texture(uN,m*vec2(.55,.8)+vec2(-uT*.04,uT*.03)).gb-.5)*.24;
  n*=mix(1.,.55,loin);n+=rem;
  float inc=mix(.62,.26,smoothstep(0.,1.6,u)); // la face se couche vers son pied
  vec3 N=normalize(vec3(n.x-pe*.55,1.,-inc+n.y)),R=reflect(d,N);R=normalize(vec3(R.x+d.x*1.5,sqrt(R.y*R.y+.016),R.z+d.z*1.5)); // jamais droit au-dessus de nous : le reflet y papillote
  float fr=.03+.90*pow(1.-clamp(dot(-d,N),.16,1.),3.6);
  // l'eau : noire au pied, verte là où la lumière traverse la crête
  vec3 vif=cW*2.6+vec3(.0,.055,.046)*(cL.g+cG.g*.5)*1.4+cG*vec3(.16,.13,.10)*ve+vec3(.02,.05,.07)*uHp.w;
  float tr=max(exp(-u*3.4)*haut*(.35+.75*ve)*(1.+n.x*.9+n.y*.6),0.);
  vec3 c=mix(cW*(.50+.5*haut)*(1.-.55*smoothstep(.2,1.5,u)),plafond_bas(R,0.),clamp(fr,0.,.9)*.8);
  c+=vif*tr*1.5+FL*vec3(.12,.30,.34)*tr;
  // l'écume : un rouleau épais à la crête, des nappes qui se déchirent, puis des fils
  float g1=texture(uN,m*vec2(.019,.052)+fk*.17).r,g2=texture(uN,m*vec2(.13,.21)).r;
  float D=br*haut*exp(-u*(2.6+2.*g2))*1.25;
  D=max(D,bp*exp(-ap*.62)*exp(-u*.85)*(.28+1.05*smoothstep(.34,.68,g1))*.95);
  D+=.30*smoothstep(.52,.80,g1)*exp(-u*.6)-.19;
  D+=le*exp(-u*4.)*.85; // l'eau se brise contre le pied des lettres
  if(D>.02){
    vec2 mq=m*vec2(.62,1.12)+(texture(uN,m*.11).gb-.5)*1.7;
    float f1=mailles(mq),f2=mailles(mq*3.1+7.3),bd=.06+px*eg*.8;
    // de larges mailles ; là où l'écume est épaisse, de petites bulles seulement
    float mo=smoothstep(-.02-bd,.10+bd,max(D,.24)-f1*1.15)*(1.-.75*smoothstep(.30,.75,f2)*smoothstep(1.05,.35,D));
    float vol=.52+.34*g2+.30*smoothstep(.0,.6,D)-.22*clamp(n.y*2.,-1.,1.)-.10*f2;
    vec3 bl=(cL*.92+cH*.40+cG*.42*ve+vec3(.020,.027,.036)*uHp.w)*vol*mix(1.,.62,smoothstep(.0,1.6,u))+FL*.62*vol;
    c=mix(c,bl,mo*mix(.96,.62,smoothstep(.1,1.7,u))*smoothstep(.03,.46,D));
  }
  return c+(cG*ve*.55+cL*.10+FL*.9)*smoothstep(3.5*px,0.,v)*haut*.8; // le fil de la crête, à contre-jour
}
vec3 fondDuCiel(vec3 d,float az,vec2 p,vec3 lu){
  if(d.y<0.)return retenir(cH*.80+cS*.1,.26);
  vec3 z=plafond_bas(d,1.);
  z=retenir(z,.26+.42*smoothstep(.10,.19,d.y)); // là-haut, la trouée peut éclater
  if(uLune.y>.5&&uAs.z>0.){
    vec2 l=(p-uAs.xy)/uAs.z;float q=length(l),m=smoothstep(1.03,.97,q);
    z=z*(1.-m*min(1.,lu.g*1.5))+lu*m*.95+cG*(exp(-max(q-1.,0.)*1.1)*.5+exp(-max(q-1.,0.)*.30)*.28)*(1.-m);
  }
  float hc=cote(az),a=smoothstep(hc+.0012,hc-.0004,d.y);
  z=mix(z,mix(cT,cH,.45),a*.85);
  z+=vec3(1.,.66,.32)*uHp.w*lampes(az,.13)*smoothstep(.0032,0.,abs(d.y-.0045))*1.1;
  float la=az+.43;if(abs(la)<.12)z=phare(vec2(la/F,d.y/F-.008),z);
  vec2 e=eclair(vec2(az,d.y),1.2*F/uR.y);
  return z+(vec3(.86,.92,1.)*e.x*3.2+vec3(.42,.56,1.)*e.y*.55)*uFo.z;
}
// La gerbe que le navire soulève quand il enfourne. b : depuis l'étrave, en hauteurs de coque.
vec4 gerbe(vec2 b){
  float g=uGe.z;b.x+=max(b.y,0.)*.34;
  if(g<.02||abs(b.x)>3.2||b.y<-.5||b.y>3.6)return vec4(0);
  float an=atan(b.x+.1,b.y+.35),ra=length(b+vec2(.1,.35));
  float R=g*(1.1+1.5*exp(-pow((an-.45)*1.5,2.))+.8*exp(-pow((an+.75)*1.9,2.)))*(.55+.9*texture(uN,vec2(an*.55+uGe.w,.37)).r);
  float n=texture(uN,vec2(an*.42+uGe.w,ra*.17-uT*.30)).r*.6+texture(uN,vec2(an*1.9,ra*.62-uT*.85)).a*.4,q=ra/max(R,.01);
  float a=smoothstep(.40,.72,n+.62*(1.-q))*smoothstep(1.,.7,q);
  return vec4(retenir((cL*.95+cH*.4+cG*.35*vers(uS.x))*(.62+.6*n)+vec3(.03,.038,.048)*uHp.w+FL*.55,.36),a*.94);
}
// La mer démontée et le ciel derrière elle, avec ce qui flotte entre les lames. loin : la distance de ce qu'on voit.
vec3 gros_temps(vec3 d,vec2 p,float yh,vec3 lu,out float loin){
  loin=1e4;
  float az=atan(d.x,d.z),te=d.y/length(d.xz),ox=uP.x*3.,re=1.; // re : ce qui reste à voir derrière
  vec4 na=leNavire(p),bo=laBouee(p);
#ifdef NAVIRE
  vec4 ge=gerbe((p-uShip.xy)/uShip.z-vec2(.15,.1+2.6*uBal.y));na=vec4(mix(na.rgb,ge.rgb,ge.a/max(ge.a+na.a*(1.-ge.a),1e-3)),ge.a+na.a*(1.-ge.a));
#endif
  vec3 c=vec3(0);vec2 rem=vec2(0),rn=vec2(0);
  if(uNb.x+uNb.y>0&&d.y<-.012){float t=1.55/-d.y;rem=remous(d.xz*t+vec2(ox,0.),max(-d.y,.03),rn)*smoothstep(60.,20.,t);}
  for(int k=0;k<9;k++){
    float r=LA[k].x,A=uOn[k].w,fk=float(k);
    // ce qui flotte plus près que cette lame passe devant elle
    float wn=smoothstep(r*1.08,r,uGe.x)*na.a,wb=smoothstep(r*1.08,r,uGe.y)*bo.a;
    c+=re*wn*na.rgb;re*=1.-wn;na.a*=1.-wn/max(na.a,1e-3);
    c+=re*wb*bo.rgb;re*=1.-wb;bo.a*=1.-wb/max(bo.a,1e-3);
    float s=az*r+ox,Y=uHo.x+r*te,px=r*F*1.25/uR.y,y=Y-LA[k].y;
    if(y>A*2.6)continue;
    float pl=max(y,0.);pl*=pl;s+=.42*pl/A*smoothstep(6.,1.,fk); // la crête se penche
    float h=profil(k,s),e=px*3.,pe=(profil(k,s+e)-h)/e;
    h+=(texture(uN,vec2(s*.21/(A+.3),fk*.13+.02*uT)).a-.5)*.10*A; // un bord rongé, jamais une courbe de règle
    float v=(h-Y)/sqrt(1.+pe*pe),a=smoothstep(-px,px,v);
    if(a>0.){
      float le=0.;
      if(uHp.y>.003&&k<4){vec2 l=(vec2(p.x,p.y+v/(r*F)+.012)-uHero.xy)/uHero.zw;if(l.x>0.&&l.x<1.&&l.y<1.)le=texture(uX,vec2(l.x,1.-max(l.y,.04))).a*uHp.y*smoothstep(-.05,.02,l.y);}
      vec3 m=lame(k,d,s,max(v,0.),az,pe,(h-LA[k].y)/A,px,le,rn);
      if(rem.y>0.)m+=(cH*.42+cL*.16)*(max(rem.x,0.)*.4+rem.y*.12);
      // la distance se perd dans l'eau pulvérisée, au pied des lames d'abord
      vec3 br=cH*.80+cS*.10+cG*.14*vers(az)+FL*.07;
      m=retenir(mix(m,br,min(.9,(1.-exp(-r*.0042))*.8+smoothstep(.4,2.2,v/(A+.3))*.35*smoothstep(1.,5.,fk))),.26);
      c+=re*a*m;if(a*re>.25)loin=r;
      re*=1.-a;
    }
    // embruns : le vent arrache la crête
    if(re>.01&&v<0.){
      float eh=-v/A,ph=(6.28319/LA[k].z)*(s+eh*A*1.1)+uOn[k].x,id=floor(ph/6.28319+.5),q=ph-id*6.28319;
      float b=texture(uN,vec2(s*.10/A+uT*.21,Y*.30/A)+eh*.12).r*.6+texture(uN,vec2(s*.31/A+uT*.5,Y*.7/A)).a*.4;
      float em=smoothstep(.35,.8,h1(vec2(id,fk*7.+1.)))*exp(-q*q*2.2-eh*3.2)*smoothstep(.36,.72,b)*.75;
      c+=re*em*retenir(cL*.8+cH*.5+FL*.4,.26);re*=1.-em;
    }
    if(re<.004)break;
  }
  c+=re*na.a*na.rgb;re*=1.-na.a;
  c+=re*bo.a*bo.rgb;re*=1.-bo.a;
  if(re>.004)c+=re*fondDuCiel(d,az,p,lu);
  // la lumière de l'objectif, sous la surface, et l'eau sombre où s'écrit la page
  float fd=smoothstep(.05,.24,yh-p.y)*uGoal.z*2.3;
  c=mix(c,c*.42+cW*.10+cM*.005,fd);
  vec2 co=p-uGoal.xy,gg=co*vec2(.55,1.);
  c+=vec3(1.,.60,.22)*uGoal.z*uMa.z*(.94+.06*sin(uT*.8))*(exp(-dot(co,co)*1500.)*5.+exp(-dot(gg,gg)*70.)*1.1+exp(-dot(gg,gg)*13.)*.16);
  return c;
}
// Le phare d'Ouistreham tourne : un pinceau de lumière dans l'air chargé d'eau, qui balaie la mer et passe sur nous.
vec3 faisceau(vec3 d,float loin){
  float k=max(uHp.w,.30);
  vec3 P=vec3(-25.,4.3,54.5),b=normalize(vec3(sin(uHo.z),-.012,cos(uHo.z))); // à l'azimut -0,43
  // les deux points les plus proches, sur le regard et sur le pinceau
  float db=dot(d,b),dp=dot(d,P),bp=dot(b,P),n=max(1.-db*db,1e-4);
  float s=(dp*db-bp)/n,r=dp+s*db;
  if(r<0.||s<0.)return vec3(0);
  float w=.55+s*.050,q=length(P+b*s-d*r)/w;
  float v=exp(-q*q*1.5)/(1.+s*.030)*exp(-s*.011)/sqrt(n+.02)*smoothstep(0.,2.,s);
  v*=smoothstep(r*.75,r*1.05,loin)*.7+.3; // la crête d'une lame le coupe
  v*=.70+.55*texture(uN,vec2(atan(d.x,d.z)*1.3+uT*.03,d.y*2.2-uT*.10)).r;
  return vec3(1.,.86,.62)*min(v*.105,.30)*k;
}
// Des grains : la pluie passe par rafales, couchée par le vent, en rideaux puis en traits.
vec3 grains(vec2 p,vec3 c){
  float pe=.52,ra=uHo.y;
  vec2 r=vec2(p.x-p.y*pe,p.y);
  float vo=texture(uN,vec2(r.x*.34+uT*.21,p.y*.10+uT*.36)).r*.6+texture(uN,vec2(r.x*1.5+uT*.52,p.y*.16+uT*.9)).r*.4;
  float fo=smoothstep(.40-.18*ra,.86,vo);
  vec3 te=cH*.30+cL*.24+cG*.06+vec3(.035,.045,.055)*uHp.w+FL*.22;
  c=mix(c,te,fo*(.05+.17*ra)*uMt.x);
  for(int i=0;i<4;i++){
    float f=float(i);vec2 u=vec2(p.x-p.y*(pe+.05*f),p.y)*vec2(26.+f*24.,1.25+f*.75);
    float col=floor(u.x),de=h1(vec2(col,f+3.));
    u.y+=uT*(6.4-f*.8)+de*13.;
    float h=h1(vec2(col,floor(u.y)+f*41.)),x=abs(fract(u.x)-.5-(de-.5)*.7),y=fract(u.y);
    float s=smoothstep(.050+.02*f,0.,x)*smoothstep(0.,.3,y)*smoothstep(.85,.3,y)*step(1.-uMt.x*(.20+.34*ra+.25*fo),h);
    c+=te*s*(.40-.07*f)*(.55+.6*fo);
  }
  return c;
}
