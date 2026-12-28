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
vec3 plafond_bas(vec3 d,float fin){
  float e=max(d.y,0.),az=atan(d.x,d.z);
  vec2 u=d.xz/(e+.15)*.135,v=vec2(uT*.0085,-uT*.0036);
  float a=textureLod(uN,u*.36+v*.55,0.).r,b=texture(uN,u*.92+v+a*.35).r,n=a*.55+b*.45;
  // le ventre des nuages : des rouleaux, éclairés du côté de la trouée
  vec2 g=vec2(az-uS.x*.0-clamp(atan(uS.x,uS.z),-.62,.62),e-.235);
  vec2 so=normalize(vec2(-g.x,.35))*.045;
  float n2=texture(uN,(u+so)*.36+v*.55).r*.55+texture(uN,(u+so)*.92+v+a*.35).r*.45;
  float c=0.;if(fin>0.){c=texture(uN,u*2.6+v*1.9+b*.30).r*.7+texture(uN,u*6.3+v*3.1+b*.4).r*.3;n+=(c-.5)*.26;}
  float l=clamp((n2-n)*5.2+.36+(c-.5)*.55,0.,1.);
  vec3 k=mix(cS,cL,l*l*(3.-2.*l)*.85);
  k*=.62+.62*smoothstep(.80,.25,n);
  // la trouée et ses bords d'argent ; dessous, la lumière tombe en rais
  float ou=exp(-dot(g*vec2(2.5,8.5),g*vec2(2.5,8.5)));
  float tr=smoothstep(.50,.98,ou*.95+(.52-n)*1.5);
  k+=cG*ou*(.10+.55*l*l);
  // en plein midi la trouée serait un trou blanc : son éclat est retenu, sa matière reste
  float eg=min(1.,.36/max(dot(cG,vec3(.2126,.7152,.0722)),.01));
  k=mix(k,(cG*(.62+.5*ou)+cH*.45)*eg*(.62+.62*l),tr);
  if(fin>0.&&g.y<.03){
    float r=textureLod(uN,vec2(g.x/(.42-g.y*1.25)*.62,.41+uT*.0016),1.).r;
    k+=cG*smoothstep(.40,.78,r)*exp(-g.x*g.x*5.)*smoothstep(.03,-.05,g.y)*smoothstep(-.30,-.06,g.y)*.30;
  }
  // au loin, des rideaux de pluie descendent jusqu'à l'eau
  float p=textureLod(uN,vec2(az*.62+e*.55+uT*.0035,.19),0.).r*.7+textureLod(uN,vec2(az*2.3+e*.8+uT*.006,.57),0.).r*.3;
  float ho=exp(-e*8.5);
  k=mix(k,cH*(.55+.75*smoothstep(.68,.34,p))+cG*ou*.2,ho*.92);
  // la foudre s'allume dans l'épaisseur : le relief du nuage se voit en transparence
  vec2 f=vec2(az-uFo.x,e-.30)*vec2(1.25,2.6);
  float lu=exp(-dot(f,f)*2.6);
  k+=FL*(lu*(.06+1.05*smoothstep(.72,.30,n)*(.4+.6*l))+.055*(.4+l));
  return k;
}
float relief(vec2 p){
  float h=0.;
  for(int i=0;i<4;i++)h+=uOn[i].w*(exp(sin(dot(uOn[i].xy,p)+uOn[i].z)-1.)-.466);
  return h;
}
vec2 pente(vec2 p){
  vec2 g=vec2(0);
  for(int i=0;i<4;i++){float t=dot(uOn[i].xy,p)+uOn[i].z;g+=uOn[i].w*exp(sin(t)-1.)*cos(t)*uOn[i].xy;}
  return g;
}
// Le grand jour ne passe pas : une lumière de tempête reste une lumière retenue.
vec3 retenir(vec3 c){float l=dot(c,vec3(.2126,.7152,.0722));return l<.13?c:c*(.13+.26*(1.-exp((.13-l)/.26)))/l;}
float bosse(vec2 p,float lod){return (textureLod(uN,p*.0145+vec2(uT*.005,uT*.009),lod).r-.5)*1.5*uHo.w;}
// La mer démontée et le ciel derrière elle. loin : à quelle distance est l'eau (1e4 : c'est le ciel).
vec3 gros_temps(vec3 d,vec2 p,float yh,out float loin){
  loin=1e4;
  vec3 c=vec3(0);
  float az=atan(d.x,d.z),px=1.2*F/uR.y,emb=0.,t=1.5,h=1.,y0=0.;bool eau=false;
  if(d.y<.11){
    vec3 o=vec3(uP.x*3.,uHo.x,0.);
    float pas=0.;
    for(int i=0;i<72;i++){
      vec3 x=o+d*t;float s=relief(x.xz)+bosse(x.xz,1.);
      h=x.y-s;
      if(h<.0025*t){eau=true;y0=s;break;}
      // l'écume que le vent arrache aux crêtes
      emb=max(emb,smoothstep(.55,.02,h)*smoothstep(.62,1.35,s)*smoothstep(3.,9.,t)*smoothstep(150.,40.,t));
      pas=max(h*.60,.016*t);t+=pas;
      if(t>210.)break;
    }
    if(eau){float a=t-pas,b=t;for(int i=0;i<5;i++){float m=(a+b)*.5;vec3 x=o+d*m;if(x.y-relief(x.xz)-bosse(x.xz,1.)<.0025*m)b=m;else a=m;}t=b;y0=o.y+d.y*t;}
    else if(d.y<-.0015){eau=true;t=max(min(uHo.x/-d.y,900.),t);y0=0.;}
    if(eau){
      loin=t;
      vec2 w=(o+d*t).xz;float fl=smoothstep(10.,120.,t),lo=log2(max(1.,t*.05));
      vec2 g=pente(w)*smoothstep(230.,90.,t);
      g+=(vec2(bosse(w+vec2(.5,0),1.),bosse(w+vec2(0,.5),1.))-bosse(w,1.))*2.*smoothstep(200.,60.,t);
      vec2 n=(texture(uN,w*.043+vec2(uT*.010,uT*.014)).gb-.5)*1.15+(texture(uN,w*.137+vec2(uT*.024,uT*.021)).gb-.5)*.95+(texture(uN,w*.41+vec2(uT*.05,-uT*.036)).gb-.5)*.55;
      n*=mix(.85,.35,fl);
      n+=(texture(uN,w*1.7+vec2(uT*.9,-uT*.7)).gb-.5)*uMt.x*.7*(1.-fl);
      vec2 rem=vec2(0);
      if(uNb.x+uNb.y>0)rem=remous(w,max(-d.y,.03),n)*smoothstep(60.,20.,t);
      vec3 N=normalize(vec3(n.x-g.x,1.,n.y-g.y)),R=reflect(d,N);R.y=abs(R.y)+.05;R=normalize(R);
      float ve=clamp(dot(-d,N),0.,1.),fr=.025+.93*pow(1.-ve,4.6);fr=mix(fr,.55,fl*.7);
      // l'eau : presque noire dans les creux, verte là où la lumière traverse la crête
      float cr=smoothstep(-.7,1.5,y0),vers=exp(-pow((az-clamp(atan(uS.x,uS.z),-.62,.62))*1.5,2.));
      vec3 eau0=cW*(.34+.95*cr);
      eau0+=(cW*1.4+vec3(.0,.030,.024)*(cG+cL).g)*cr*cr*(.45+1.5*vers)*(1.-fl*.6);
      eau0+=FL*vec3(.05,.16,.17)*cr;
      c=mix(eau0,plafond_bas(R,0.),fr);
      c*=.70+.42*smoothstep(-1.1,.9,y0); // les creux gardent leur ombre
      // sous la foudre, une traînée d'éclats
      float ra=(atan(R.x,R.z)-uFo.x);c+=FL*uFo.z*exp(-ra*ra*150.)*smoothstep(.42,.05,R.y)*1.1;
      // écume : des crêtes qui déferlent, puis des traînées dans le lit du vent
      vec2 q=vec2(dot(w,vec2(.86,.51)),dot(w,vec2(-.51,.86)));
      float f1=textureLod(uN,q*vec2(.050,.115)+vec2(uT*.010,0.),lo).r,f2=textureLod(uN,q*vec2(.31,.55)+vec2(uT*.03,uT*.01),lo).a,f3=textureLod(uN,q*vec2(1.1,1.7),lo).a;
      float ec=f1*.55+f2*.30+f3*.15,dv=smoothstep(.55,1.55,y0-dot(g,vec2(.3,.9))*.55);
      // près de l'œil, l'écume a ses bulles et ses trous ; au loin, une masse
      float f4=textureLod(uN,q*vec2(2.9,4.3)+f2*.3,lo).a;ec+=(f4-.5)*.22*(1.-fl);
      float mo=smoothstep(.61,.80,ec+dv*.20)*(.25+.75*dv);
      float st=smoothstep(.56,.80,textureLod(uN,q*vec2(.021,.34)+vec2(uT*.006,.3),lo).r)*smoothstep(.42,.62,f2)*.34*(1.-fl);
      vec3 bl=(cL*.95+cH*.42+cG*.16*vers+vec3(.02,.026,.034)*uHp.w)*(.34+.62*f3+.42*f2-.22*clamp(g.y*1.6,-1.,1.))+FL*.5;
      c=mix(c,bl,min(1.,mo*1.05+st));
      if(rem.y>0.)c+=(cH*.42+cL*.16)*(max(rem.x,0.)*.4+rem.y*.12);
      // la lumière de l'objectif, sous la surface, et l'eau sombre où s'écrit la page
      float fd=smoothstep(.05,.24,yh-p.y)*uGoal.z*2.3;
      c=mix(c,(cW*.32+cM*.010)*(1.+n.y*1.1+n.x*.5)+c*.18,fd);
      vec2 co=p-uGoal.xy+n*.008,gg=(p-uGoal.xy)*vec2(.55,1.)+n*.04;
      c+=vec3(1.,.60,.22)*uGoal.z*uMa.z*(.94+.06*sin(uT*.8))*(exp(-dot(co,co)*1500.)*5.+exp(-dot(gg,gg)*70.)*1.1+exp(-dot(gg,gg)*13.)*.16);
      // la distance se perd dans l'eau pulvérisée
      vec3 br=cH*.80+cS*.10+cG*.12*vers+FL*.07;
      c=retenir(mix(c,br,(1.-exp(-max(t-6.,0.)*.0115))*.86));
    }
  }
  if(!eau){
    c=retenir(plafond_bas(d,1.));
    float hc=cote(az),a=smoothstep(hc+.0012,hc-.0004,d.y);
    c=mix(c,mix(cT,cH,.45),a*.85);
    c+=vec3(1.,.66,.32)*uHp.w*lampes(az,.13)*smoothstep(.0032,0.,abs(d.y-.0045))*1.1;
    float la=az+.43;if(abs(la)<.12)c=phare(vec2(la/F,d.y/F-.008),c);
    vec2 e=eclair(vec2(az,d.y),px);
    c+=(vec3(.86,.92,1.)*e.x*3.2+vec3(.42,.56,1.)*e.y*.55)*uFo.z;
  }
  if(emb>0.){
    float b=texture(uN,p*vec2(1.5,3.4)+vec2(uT*.30,uT*.05)).r*.6+texture(uN,p*vec2(4.6,8.)+vec2(uT*.62,uT*.13)).a*.4;
    c=mix(c,cL*.75+cH*.5+FL*.35,emb*smoothstep(.34,.74,b)*.62);
  }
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
  vec3 te=cH*.42+cL*.38+cG*.08+vec3(.035,.045,.055)*uHp.w+FL*.22;
  c=mix(c,te,fo*(.10+.26*ra)*uMt.x);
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
