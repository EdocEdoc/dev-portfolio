/* Vince Aaron Genodipa: the flight. Raw WebGL2, no dependencies.
   The portrait is not a picture: it is the live output of a small neural network that
   js/mind.js trains in a worker while the page is open. The GPU runs the same network here
   (see "The mind on the GPU"), so every neuron can be shown and the sky can be dreamed by it.
   One canvas sits behind the page. The scroll position picks a point on a list of
   STOPS (see below) and everything (particles, black hole, gates, screens, sunrise)
   is interpolated from it. Runs only when <html> has the class "fx", which the inline
   script in index.html sets; without it the page is a plain readable document. */
(() => {
  "use strict";
  const root = document.documentElement;
  if (!root.classList.contains("fx")) return;

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t * t * (3 - 2 * t);

  const canvas = $("#cosmos");
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
  const bail = (why) => {
    console.warn("[cosmos] using the still page:", why);
    root.classList.remove("fx");
    canvas.remove();
  };
  if (!gl) return bail("no WebGL2");
  const hdr = !!gl.getExtension("EXT_color_buffer_float") || !!gl.getExtension("EXT_color_buffer_half_float");

  const small = Math.min(innerWidth, innerHeight) < 620;
  const SIDE = small ? 236 : 390; // particles = SIDE * SIDE
  const N = SIDE * SIDE;
  const FILL = 380 / SIDE; // fewer particles are drawn larger, so faces and letters stay solid

  /* ================================================================ Shaders */
  const NOISE = `
    float h11(float n){return fract(sin(n*127.1)*43758.5453);}
    float h31(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
      return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
                 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
    float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*noise(p);p=p*2.03+7.1;a*=.5;}return s;}`;
  const HEAD = "#version 300 es\nprecision highp float;precision highp int;\n";
  const QUAD = `${HEAD}out vec2 vUv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUv=p;gl_Position=vec4(p*2.-1.,0,1);}`;

  /* Sky, black hole (light really is bent, step by step) and the sunrise */
  const BG = `${HEAD}in vec2 vUv;out vec4 o;
    uniform float uT,uAsp,uBH,uDist,uInc,uRoll,uHz,uStars,uYaw;uniform vec2 uOff;uniform int uSteps;uniform sampler2D uDream;uniform float uDr;
    ${NOISE}
    // What the network's last layer makes of coordinates it was never taught
    vec3 dream(vec2 uv){
      vec3 v=texture(uDream,uv).xyz*2.-1.;
      float f=v.x*3.2+v.y*1.4,w=fwidth(f)*1.2+.012,l=smoothstep(w,0.,abs(fract(f)-.5)*1.-.0);
      float m=smoothstep(.05,.95,v.y*.5+.5),g=smoothstep(.25,.95,v.z*.5+.5);
      vec3 c=mix(vec3(.004,.03,.03),vec3(.02,.24,.22),m*m)+vec3(1.,.56,.05)*pow(g,3.)*.5+vec3(.9,.25,.08)*pow(1.-m,5.)*.22;
      return c*(.55+.45*v.x)+l*mix(vec3(.12,.55,.5),vec3(1.,.72,.2),g)*.24;
    }
    vec3 sky(vec3 d){
      float c=cos(uYaw),s=sin(uYaw);d.xz=mat2(c,-s,s,c)*d.xz;
      vec3 col=vec3(0);
      for(int k=0;k<2;k++){
        float n=k==0?70.:130.;vec3 p=d*n,i=floor(p),f=fract(p)-.5;float h=h31(i+float(k)*31.);
        if(h>.955){vec3 j=vec3(h31(i+3.),h31(i+5.),h31(i+9.))-.5;float r=length(f-j*.5);
          float b=smoothstep(k==0?.17:.22,0.,r)*(k==0?1.3:.7);
          b*=.7+.3*sin(uT*(1.+h*2.)+h*900.);
          col+=b*mix(vec3(.55,.95,.9),vec3(1.,.8,.5),step(.982,h));}
      }
      float n=fbm(d*2.4+3.),m=fbm(d*4.7+n*2.);
      col+=vec3(.012,.085,.078)*pow(n,2.)*3.*smoothstep(.2,.8,m)+vec3(.12,.06,.005)*smoothstep(.55,.9,m)*n;
      if(uDr>.005)col=col*(1.-uDr*.6)+dream(vec2(atan(d.x,-d.z)*.42,d.y*.72)+.5)*uDr;
      return col*uStars;
    }
    void main(){
      vec2 p=(vUv*2.-1.)*vec2(uAsp,1.);vec3 col=vec3(0);
      if(uBH>.01){
        vec2 q=p-uOff;float cr=cos(uRoll),sr=sin(uRoll);q=mat2(cr,-sr,sr,cr)*q;
        vec3 ro=vec3(0,sin(uInc),cos(uInc))*uDist,f=-normalize(ro),r=vec3(1,0,0),u=cross(r,f);
        vec3 v=normalize(f*2.4+r*q.x+u*q.y),P=ro,c=cross(P,v);float h2=dot(c,c),tr=1.,cap=0.;vec3 em=vec3(0);
        float jit=h31(vec3(gl_FragCoord.xy,fract(uT)*60.));
        for(int i=0;i<uSteps;i++){
          float R2=dot(P,P),R=sqrt(R2);
          if(R<1.){cap=1.;break;}
          if(R>uDist+7.&&dot(P,v)>0.)break;
          float dt=clamp(R*.13,.05,1.4);if(i==0)dt*=jit;
          v+=-1.5*h2*P/(R2*R2*R)*dt;vec3 Q=P+v*dt;
          if(P.y*Q.y<0.){
            vec3 X=mix(P,Q,P.y/(P.y-Q.y));float d=length(X.xz);
            if(d>2.3&&d<7.4){
              vec2 a=X.xz/d;float w=uT*.32,cw=cos(w),sw=sin(w);vec2 b=mat2(cw,-sw,sw,cw)*a;
              float g=fbm(vec3(b*1.7,d*2.6))*.65+noise(vec3(b*5.,d*11.))*.35;
              float fall=smoothstep(2.3,2.9,d)*pow(smoothstep(7.4,2.5,d),1.7);
              float dens=fall*smoothstep(.22,.75,g);
              float dop=1.+.34*dot(vec3(-a.y,0.,a.x),-normalize(v));
              vec3 hot=mix(vec3(.75,.2,.02),vec3(1.,.66,.1),smoothstep(6.5,3.6,d));hot=mix(hot,vec3(1.,.95,.82),smoothstep(3.7,2.5,d));
              em+=tr*hot*dens*dop*dop*1.7;tr*=1.-clamp(dens*.85,0.,.95);
            }
          }
          P=Q;
        }
        vec3 bh=em+(cap>.5?vec3(0):sky(normalize(v))*tr);
        col=mix(sky(normalize(vec3(p,-2.4))),bh,uBH);
      } else col=sky(normalize(vec3(p,-2.4)));

      if(uHz>.001){
        float R=3.4;vec2 c=vec2(0.,-R-1.12+uHz*1.15);float d=length(p-c)-R;vec2 top=c+vec2(0.,R);
        vec3 man=vec3(1.,.714,.102);float e=uHz*uHz;
        float body=smoothstep(.004,-.004,d);
        vec3 land=vec3(.004,.02,.018)+man*.5*exp(d*9.)*e;
        col=mix(col,land,body*smoothstep(0.,.1,uHz));
        float air=(1.-body);
        col+=man*air*exp(-d*mix(9.,1.1,e))*(.25+e*1.1)*smoothstep(0.,.12,uHz);
        col+=vec3(1.,.9,.7)*exp(-abs(d)*90.)*(.35+e)*exp(-abs(p.x)*mix(1.6,.4,e));
        vec2 s=p-top;col+=vec3(1.,.88,.62)*(.035*e/(length(s*vec2(.55,1.))+.03)+.02*e/(abs(s.y)*9.+.04)*exp(-abs(s.x)*.8));
        col=mix(col,man,smoothstep(.72,1.,uHz));
      }
      o=vec4(col,1.);
    }`;

  /* Particles: every shape is one layer of a texture array; the GPU morphs between two */
  const PT_V = `${HEAD}uniform highp sampler2DArray uPos;uniform mediump sampler2DArray uCol;
    uniform mat4 uVP,uM;uniform int uA,uB,uSide;uniform float uMix,uT,uPx,uTravel,uTurb,uShock,uShockA,uAsp;uniform vec2 uMouse,uShockO;uniform float uMouseF,uSolid,uHurt;uniform sampler2D uFace;
    out vec4 vC;
    ${NOISE}
    vec3 shape(vec4 d,int l,float r){
      vec3 p=d.xyz;
      if(l==1){float R=length(p.xz),a=uT*.9*pow(max(R,.3),-1.5),c=cos(a),s=sin(a);p.xz=mat2(c,-s,s,c)*p.xz;}
      else if(l==2){p.z=mod(p.z+uTravel,42.)-36.;}
      else if(l==3){float k=floor(r*3.),a=uT*(.35+k*.2)*(mod(k,2.)<.5?1.:-1.),c=cos(a),s=sin(a);if(length(p)>.5){if(k<.5)p.xz=mat2(c,-s,s,c)*p.xz;else if(k<1.5)p.yz=mat2(c,-s,s,c)*p.yz;else p.xy=mat2(c,-s,s,c)*p.xy;}}
      else if(l==5){float a=uT*.25,c=cos(a),s=sin(a);p.xz=mat2(c,-s,s,c)*p.xz;p.y+=sin(uT*1.3+floor(atan(p.z,p.x)*1.2))*.05;}
      else if(l==7){p.y+=sin(p.x*3.+uT*5.+r*6.)*.05*smoothstep(.6,-1.6,p.x);}
      else if(l==8){float a=uT*(1.1-p.y*.5),c=cos(a),s=sin(a);p.xz=mat2(c,-s,s,c)*p.xz;}
      return p;
    }
    // Where this particle sits in the picture is packed into its colour bytes
    vec4 see(ivec2 t){vec4 k=texelFetch(uCol,ivec3(t,0),0)*255.;return textureLod(uFace,vec2(k.x*256.+k.y,k.z*256.+k.w)/65535.,0.);}
    vec4 paint(ivec2 t,int l,vec4 f){
      if(l!=0)return texelFetch(uCol,ivec3(t,l),0);
      float L=dot(f.rgb,vec3(.3,.59,.11)),e=smoothstep(.15,.5,f.a)*smoothstep(.95,.6,f.a);
      vec3 q=mix(f.rgb,f.rgb*f.rgb*1.2,.5);return vec4(mix(q,vec3(dot(q,vec3(.3,.59,.11))),.14)*vec3(.97,.99,.96)+vec3(.016,.026,.028)*f.a+vec3(.2,.7,.62)*e*.28,smoothstep(.12,.6,f.a)*.97);
    }
    void main(){
      ivec2 t=ivec2(gl_VertexID%uSide,gl_VertexID/uSide);float r=h11(float(gl_VertexID)+.5),r2=h11(float(gl_VertexID)*1.7+3.);
      vec4 a=texelFetch(uPos,ivec3(t,uA),0),b=texelFetch(uPos,ivec3(t,uB),0);
      // which ring a point of the armillary belongs to is stored in its order, not at random
      float ra=uA==3?fract(float(gl_VertexID)/3.)+.01:r,rb=uB==3?fract(float(gl_VertexID)/3.)+.01:r;
      float m=smoothstep(r*.5,r*.5+.5,uMix);
      vec4 F=vec4(0);
      if(uA==0||uB==0){
        F=see(t);float lift=.25+F.a*.75;
        vec3 j=vec3(noise(vec3(a.xy*5.,uT*3.)),noise(vec3(a.yx*5.,uT*3.+9.)),noise(vec3(a.xy*9.,uT*4.+4.)))-.5;
        if(uA==0){a.z*=lift;a.xyz+=j*uHurt*vec3(.5,.25,1.6);}
        if(uB==0){b.z*=lift;b.xyz+=j*uHurt*vec3(.5,.25,1.6);}
      }
      vec3 p=mix(shape(a,uA,ra),shape(b,uB,rb),m);float w=mix(a.w,b.w,m),k=sin(m*3.14159);
      vec3 q=p*1.1+uT*.12;
      vec3 cu=vec3(noise(q+11.),noise(q+37.),noise(q+71.))-.5;
      p+=cu*k*uTurb*3.;
      float an=k*uTurb*(1.2+r2),c=cos(an),s=sin(an);p.xz=mat2(c,-s,s,c)*p.xz;
      p+=(vec3(noise(q*2.+r*(1.-uSolid)),noise(q*2.+9.),noise(q*2.+19.))-.5)*.022;
      vec4 v=uVP*(uM*vec4(p,1.));
      vec2 n=v.xy/v.w,d=(n-uMouse)*vec2(uAsp,1.);float f=exp(-dot(d,d)*26.)*uMouseF;
      n+=normalize(d+1e-4)/vec2(uAsp,1.)*f*(.05+.1*r2);
      vec2 e=(n-uShockO)*vec2(uAsp,1.);float l=length(e)-uShock,g=exp(-l*l*60.)*uShockA;
      n+=normalize(e+1e-4)/vec2(uAsp,1.)*g*(.08+.2*r);
      v.xy=n*v.w;gl_Position=v;
      gl_PointSize=clamp(w*uPx/v.w*(1.+g*1.5+f*.6),1.,uPx*.05);
      vec4 C=mix(paint(t,uA,F),paint(t,uB,F),m);C.rgb+=vec3(1.,.3,.05)*uHurt*.3*F.a*step(.75,r2);
      float near=smoothstep(.4,1.6,v.w);
      vC=vec4(C.rgb*(1.+k*.9+g*2.+f*.5),C.a*near);
      if(w<=0.)gl_Position=vec4(2,2,2,1);
    }`;
  const PT_F = `${HEAD}in vec4 vC;out vec4 o;uniform float uDim,uSolid;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.18,d)*vC.a*uDim;o=vec4(vC.rgb*a,a*uSolid);}`;

  const ST_V = `${HEAD}uniform mat4 uVP;uniform float uTravel,uLen;out float vA;out vec3 vC;${NOISE}
    void main(){float i=float(gl_VertexID/2),e=float(gl_VertexID%2);float a=h11(i)*6.283,r=.7+pow(h11(i+.3),.6)*8.;
      float z=mod(h11(i+.7)*46.+uTravel*(1.+h11(i+.1)*.4),46.)-40.;
      vec3 p=vec3(cos(a)*r,sin(a)*r,z-e*uLen*(.6+h11(i+.9)));gl_Position=uVP*vec4(p,1.);
      vA=(1.-e)*smoothstep(-40.,-18.,z)*smoothstep(5.6,3.,z);vC=mix(vec3(.5,.95,.88),vec3(1.,.72,.25),step(.45,h11(i+.5)));}`;
  const ST_F = `${HEAD}in float vA;in vec3 vC;out vec4 o;uniform float uI;void main(){o=vec4(vC*vA*uI,0.);}`;

  /* Approval gate: an iris of nine blades in a ticking ring */
  const GT_V = `${HEAD}uniform mat4 uVP,uM;out vec2 p;void main(){p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.8-1.4;gl_Position=uVP*(uM*vec4(p,0,1));}`;
  const GT_F = `${HEAD}in vec2 p;out vec4 o;uniform float uT,uOpen,uAl,uWait;uniform int uSlice;uniform vec3 uC;
    void main(){
      float r=length(p),a=atan(p.y,p.x);vec3 c=vec3(0);float al=0.;
      if(uSlice==0){
        float ap=.07+uOpen*.97,rot=uOpen*1.5+.2+uT*.03,w=.003+fwidth(r);
        float tw=(1.-r)*(1.-r)*1.9*(1.-uOpen*.8);vec2 p0=p;vec2 p=mat2(cos(tw),-sin(tw),sin(tw),cos(tw))*p0;float inside=smoothstep(1.,.985,r);
        float dm=-9.,ln=0.,sh=0.;
        for(int i=0;i<9;i++){float t=6.28318*float(i)/9.+rot;vec2 d=vec2(cos(t),sin(t));float n=dot(p,d)-ap,u=dot(p,vec2(-d.y,d.x));
          if(n>dm){dm=n;sh=u;}
          ln+=smoothstep(w*1.6,0.,abs(n))*step(-ap*.37,u);
          ln+=.10*exp(-abs(n)*26.)*step(-ap*.37,u);}
        float bl=smoothstep(-w,w,dm)*inside;
        al=bl*.94;c=bl*(vec3(.008,.035,.032)+uC*.10*(.5+.5*sin(sh*9.))*(1.-r*.6))+uC*ln*inside*bl*.62;
        c+=uC*(1.-uOpen)*.10/(r*r*30.+.07)*(uWait*(.75+.25*sin(uT*2.4))+.15);
        c+=uC*(.010/(abs(r-1.)+.007));
        al=max(al,smoothstep(.03,.012,abs(r-1.02)));
      } else if(uSlice==1){
        float t=a/6.28318*72.+uT*.6,k=smoothstep(.36,.3,abs(fract(t)-.5))*smoothstep(1.17,1.16,r)*smoothstep(1.085,1.095,r);
        c=uC*k*(.35+.65*step(.7,fract(floor(t)*.137)));
      } else if(uSlice==2){
        float s=step(.35,fract(a/6.28318*3.-uT*.05));c=uC*s*.007/(abs(r-1.24)+.006)*smoothstep(1.4,1.26,r);
      } else {
        float s=step(.6,fract(a/6.28318*5.+uT*.08));c=vec3(.5,.95,.88)*s*.004/(abs(r-1.32)+.005)*smoothstep(1.4,1.33,r);
      }
      o=vec4(c*uAl,al*uAl);
    }`;

  /* Product screens: curved glass on a helix, bent by scroll speed */
  const SC_V = `${HEAD}uniform mat4 uVP,uM;uniform float uBend,uCurve;out vec2 vUv;const int W=28;
    void main(){int q=gl_VertexID/6,k=gl_VertexID%6;ivec2 g=ivec2(q%W,q/W);
      ivec2 c=k==0?ivec2(0):k==1||k==3?ivec2(1,0):k==2||k==5?ivec2(0,1):ivec2(1);vUv=vec2(g+c)/vec2(W,14.);
      vec2 p=(vUv-.5)*vec2(3.2,2.);float z=-uCurve*p.x*p.x;z+=uBend*sin((vUv.y)*3.14159)*.9;p.x+=uBend*(vUv.y-.5)*.5;
      gl_Position=uVP*(uM*vec4(p,z,1.));}`;
  const SC_F = `${HEAD}in vec2 vUv;out vec4 o;uniform sampler2D uTex,uDream;uniform float uAl,uShift,uT,uOn;uniform vec2 uMouse;
    void main(){
      vec2 u=vec2(vUv.x,1.-vUv.y),d=abs(vUv-.5)*vec2(3.2,2.);vec2 q=d-vec2(1.6,1.)+.07;float s=length(max(q,0.))+min(max(q.x,q.y),0.)-.07,w=fwidth(s);
      float a=smoothstep(w,-w,s);
      float R=texture(uTex,u+vec2(uShift,0)).r,G=texture(uTex,u).g,B=texture(uTex,u-vec2(uShift,0)).b;vec3 c=vec3(R,G,B);
      c*=mix(.34,.94,uOn);
      float sheen=exp(-pow((vUv.x*.8+vUv.y*.5-.65-uMouse.x*.45)*3.6,2.));c+=vec3(1.,.93,.8)*sheen*.10;
      c+=vec3(1.,.72,.2)*exp(-abs(s+.012)*110.)*(.35+.65*uOn);
      float n=texture(uDream,vUv*.6+.2).x,k=uOn*1.5-.1-n*.9,edge=smoothstep(.12,0.,abs(k-.1));
      float seen=mix(.34,1.,smoothstep(.0,.2,k));
      c=c*seen+vec3(1.,.66,.15)*edge*.9*step(uOn,.98);
      o=vec4(c*a*uAl,a*uAl);
    }`;

  /* The mind on the GPU. Each pass computes one layer: every tile of the target holds four
     neurons, drawn as a picture of how strongly they fire at each point. */
  const NET = `${HEAD}out vec4 o;uniform sampler2D uPrev;uniform mat4 uW[12];uniform vec4 uB,uWave[8];uniform int uMode,uN,uIdx;uniform ivec2 uTile,uOrg;uniform vec4 uAt;uniform float uDrift,uT;
    vec4 act(int g,ivec2 p){return texelFetch(uPrev,p+ivec2(g%4,g/4)*uTile,0)*2.-1.;}
    void main(){
      ivec2 p=ivec2(gl_FragCoord.xy)-uOrg;vec4 z=uB;
      if(uMode==0){
        vec2 q=((vec2(p)+.5)/vec2(uTile)*2.-1.)*vec2(1.,-1.);float c=cos(uAt.w),s=sin(uAt.w);q=uAt.xy+mat2(c,-s,s,c)*q*uAt.z;
        for(int g=0;g<4;g++){vec4 A=uWave[g*2],B=uWave[g*2+1];vec4 h=3.14159265*(vec4(A.x,A.z,B.x,B.z)*q.x+vec4(A.y,A.w,B.y,B.w)*q.y);z+=uW[g]*sin(h)+uW[g+4]*cos(h);}
      } else if(uMode<3){for(int g=0;g<12;g++)z+=uW[g]*act(g,p);}
      if(uMode==2){o=1./(1.+exp(-z));return;}
      if(uMode==3){vec4 v=vec4(0);for(int g=0;g<12;g++){vec4 a=act(g,p);float k=float(g);v+=vec4(dot(a,cos(vec4(1,2,3,4)*(k+1.))),dot(a,sin(vec4(2,5,1,3)*(k+2.))),dot(a,cos(vec4(4,1,6,2)*(k+3.))),0.);}o=vec4(sin(v.xyz*.42)*.5+.5,1.);return;}
      o=sin(z+uDrift*sin(uT*vec4(.7,.9,1.1,.8)+vec4(uIdx*4)+vec4(0,1.7,3.1,4.9)))*.5+.5;
    }`;

  /* Where neuron n of layer l hangs: a halo behind the head, or a wall to fly through */
  const WHERE = `uniform float uFly,uFz,uT,uEdge;uniform vec3 uC;
    vec4 where(int l,int n){
      float L=float(l),N=float(n),sp=(mod(L,2.)<.5?1.:-1.);
      float a=N/48.*6.28318+L*.07+uT*.035*sp;float r=(1.47+L*.36)*uC.z,s=(.082+L*.02)*uC.z;
      vec4 halo=vec4(vec3(uC.xy,0.)+vec3(cos(a)*r,sin(a)*r,-.7-L*.35+sin(a*3.+uT*.6)*.08),s);
      bool in2=n<16;float k=in2?N/16.:(N-16.)/32.;float b=k*6.28318+L*.5+uT*.06*sp;float R=in2?1.75:3.15;
      vec4 wall=vec4(cos(b)*R*1.25,sin(b)*R,-7.-(2.-L)*11.+uFz+sin(b*2.+uT)*.25,in2?.3:.27);
      return mix(halo,wall,smoothstep(0.,1.,clamp(uFly*1.5-fract(N*.618)*.5,0.,1.)));
    }`;
  const NR_V = `${HEAD}uniform mat4 uVP;out vec2 vUv;flat out ivec2 vI;out float vA;${WHERE}
    void main(){vI=ivec2(gl_InstanceID/48,gl_InstanceID%48);vec4 w=where(vI.x,vI.y);vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);vUv=q;
      vec3 p=w.xyz+vec3((q-.5)*2.*w.w*vec2(.92,1.),0.);gl_Position=uVP*vec4(p,1.);vA=smoothstep(.5,2.2,gl_Position.w)*smoothstep(42.,20.,gl_Position.w)*mix(smoothstep(uEdge-.12,uEdge+.3,gl_Position.x/gl_Position.w),1.,uFly);}`;
  const NR_F = `${HEAD}in vec2 vUv;flat in ivec2 vI;in float vA;out vec4 o;uniform sampler2D uL0,uL1,uL2;uniform float uAl;
    void main(){
      int g=vI.y/4;vec2 u=(vec2(g%4,g/4)+clamp(vUv,.01,.99))/vec2(4.,3.);vec4 t=vI.x==0?texture(uL0,u):vI.x==1?texture(uL1,u):texture(uL2,u);
      float v=clamp((t[vI.y%4]*2.-1.)*1.3,-1.,1.);vec3 c=v>0.?mix(vec3(.02,.05,.045),vec3(1.,.69,.12),v*v)*(.4+v*.55):mix(vec3(.02,.05,.045),vec3(.12,.66,.6),v*v)*(.4-v*.5);
      vec2 d=abs(vUv-.5)*2.;float e=max(d.x,d.y),f=smoothstep(1.,.97,e);c+=vec3(1.,.8,.4)*smoothstep(.93,.97,e)*.5;
      o=vec4(c,.96)*f*vA*uAl;
    }`;
  const LK_V = `${HEAD}uniform mat4 uVP;uniform highp sampler2D uLinks;out float vS,vR,vW,vA;${WHERE}
    void main(){int k=gl_VertexID/24,j=gl_VertexID%24;float s=float((j+1)/2)/12.;vec4 d=texelFetch(uLinks,ivec2(k,0),0);
      int a=int(d.x),b=int(d.y);vec3 A=where(a/48,a%48).xyz,B=b<0?mix(vec3(uC.xy,0.)+vec3(sin(d.w*40.)*.5,cos(d.w*70.)*.6,0.),vec3(0.,0.,4.+uFz),uFly):where(b/48,b%48).xyz;
      vec3 p=mix(A,B,s);p.xy+=normalize(vec2(-(B-A).y,(B-A).x)+1e-4)*sin(s*3.14159)*(d.w-.5)*.9;gl_Position=uVP*vec4(p,1.);
      vS=s;vR=d.w;vW=d.z;vA=smoothstep(.8,3.,gl_Position.w)*smoothstep(40.,14.,gl_Position.w)*mix(smoothstep(uEdge-.12,uEdge+.3,gl_Position.x/gl_Position.w),1.,uFly);}`;
  const LK_F = `${HEAD}in float vS,vR,vW,vA;out vec4 o;uniform float uTime,uAl;void main(){float p=fract(vS-uTime*(.25+vR*.35)+vR*7.);float k=.10+1.6*pow(p,14.);vec3 c=vW>0.?vec3(1.,.66,.14):vec3(.2,.85,.76);o=vec4(c*k*uAl*vA*min(abs(vW)*1.4,1.),0.);}`;

  const DOWN = `${HEAD}in vec2 vUv;out vec4 o;uniform sampler2D uTex;uniform vec2 uPxl;uniform float uFirst;
    void main(){vec3 c=texture(uTex,vUv).rgb*4.;c+=texture(uTex,vUv+uPxl*vec2(1,1)).rgb+texture(uTex,vUv+uPxl*vec2(-1,1)).rgb+texture(uTex,vUv+uPxl*vec2(1,-1)).rgb+texture(uTex,vUv-uPxl).rgb;c/=8.;
      if(uFirst>.5){c=min(c,vec3(6.));float l=max(c.r,max(c.g,c.b));c*=smoothstep(.55,1.15,l);}o=vec4(c,1);}`;
  const UP = `${HEAD}in vec2 vUv;out vec4 o;uniform sampler2D uTex;uniform vec2 uPxl;
    void main(){vec3 c=vec3(0);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)c+=texture(uTex,vUv+uPxl*vec2(x,y)).rgb*float((2-abs(x))*(2-abs(y)));o=vec4(c/16.,1);}`;
  const POST = `${HEAD}in vec2 vUv;out vec4 o;uniform sampler2D uTex,uBloom;uniform float uCh,uWhite,uT,uAsp,uShock,uShockA,uFlash;uniform vec2 uShockO,uCen;
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){
      vec2 u=vUv,e=(vUv*2.-1.-uShockO)*vec2(uAsp,1.);float l=length(e)-uShock,g=exp(-l*l*90.)*uShockA;
      u-=normalize(e+1e-4)/vec2(uAsp,1.)*g*.03;
      vec2 d=(u-.5)*uCh;
      vec3 c=vec3(texture(uTex,u+d).r,texture(uTex,u).g,texture(uTex,u-d).b);
      c+=vec3(texture(uBloom,u+d).r,texture(uBloom,u).g,texture(uBloom,u-d).b)*.3;
      vec2 q=(vUv*2.-1.-uCen)*vec2(uAsp,1.);float r=length(q);
      c+=vec3(1.,.86,.55)*uFlash*(.16/(r*r+.05)+.6*uFlash);
      c*=1.-.28*smoothstep(.7,2.1,r)*(1.-uWhite);
      // Highlights roll off by brightness, so mango stays mango until it is truly blinding
      float M=max(c.r,max(c.g,c.b)),T=M<.72?M:.72+.28*(1.-exp(-(M-.72)/.42));c*=T/max(M,1e-4);c=mix(c,vec3(1.,.97,.9),smoothstep(1.3,5.5,M));
      float w=uWhite<=0.?0.:smoothstep(r-.9,r+.02,uWhite*4.2-1.);
      c=mix(c+vec3(1.,.8,.4)*uWhite*.7/(r+.35),vec3(1.),clamp(w,0.,1.));
      o=vec4(c+(h(gl_FragCoord.xy+fract(uT)*91.)-.5)*.022*(1.-w),1);
    }`;

  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const program = (vs, fs) => {
    const p = gl.createProgram();
    const v = compile(gl.VERTEX_SHADER, vs);
    const f = compile(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, v);
    gl.attachShader(p, f);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(gl.getShaderInfoLog(v) || gl.getShaderInfoLog(f) || gl.getProgramInfoLog(p) || "link failed");
    }
    const u = {};
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
      const { name } = gl.getActiveUniform(p, i);
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  };
  let bg, pt, streak, gate, screen, down, up, post, brain, neurons, links;
  try {
    bg = program(QUAD, BG);
    pt = program(PT_V, PT_F);
    streak = program(ST_V, ST_F);
    gate = program(GT_V, GT_F);
    screen = program(SC_V, SC_F);
    down = program(QUAD, DOWN);
    up = program(QUAD, UP);
    post = program(QUAD, POST);
    brain = program(QUAD, NET);
    neurons = program(NR_V, NR_F);
    links = program(LK_V, LK_F);
  } catch (e) {
    return bail(e.message);
  }
  gl.bindVertexArray(gl.createVertexArray());

  /* ================================================================ Shapes */
  const L = { portrait: 0, disk: 1, tunnel: 2, gates: 3, lattice: 4, swarm: 5, devices: 6, comet: 7, funnel: 8, galaxy: 9, dust: 10, name: 11 };
  const LAYERS = 12;
  const MANGO = [255, 182, 26];
  const HOT = [255, 236, 196];
  const TEAL = [70, 205, 186];
  const DEEP = [22, 110, 102];
  const R = Math.random;
  const gauss = () => (R() + R() + R() + R() - 2) * 0.9;
  const TAU = Math.PI * 2;
  const onSphere = (r) => {
    const z = R() * 2 - 1;
    const a = R() * TAU;
    const q = Math.sqrt(1 - z * z);
    return [q * Math.cos(a) * r, z * r, q * Math.sin(a) * r];
  };
  // A point on the surface of a box, with most points on its edges
  const onBox = (cx, cy, cz, w, h, d) => {
    const v = [R() - 0.5, R() - 0.5, R() - 0.5];
    const k = Math.floor(R() * 3);
    v[k] = R() < 0.5 ? -0.5 : 0.5;
    if (R() < 0.75) v[(k + 1) % 3] = R() < 0.5 ? -0.5 : 0.5;
    return [cx + v[0] * w, cy + v[1] * h, cz + v[2] * d];
  };

  // Lit from the upper right, so spheres look round
  const lit = (c, s, r) => {
    const k = 0.16 + 0.84 * clamp((s[0] * 0.5 + s[1] * 0.62 + s[2] * 0.6) / r) ** 1.3;
    return c.map((v) => v * k);
  };
  // Each returns [x, y, z, size, [r, g, b], alpha]
  const AGENTS = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * TAU;
    return [Math.cos(a) * 1.05, Math.sin(a * 2) * 0.28, Math.sin(a) * 1.05];
  });
  const CLUSTERS = [
    [-1.5, 0.7, 0.2, MANGO],
    [1.4, 0.9, -0.5, TEAL],
    [1.6, -0.8, 0.4, HOT],
    [-1.3, -0.9, -0.3, [120, 230, 170]],
  ];
  const SHAPES = {
    [L.disk]: () => {
      const r = 0.55 + R() ** 1.7 * 2.1;
      const a = R() * TAU + r * 1.4;
      return [Math.cos(a) * r, gauss() * 0.035 * r, Math.sin(a) * r, 0.011, r < 0.85 ? HOT : R() < 0.85 ? MANGO : TEAL, 0.55];
    },
    [L.tunnel]: () => {
      const a = R() * TAU;
      const r = 2.3 + R() * R() * 4;
      return [Math.cos(a) * r, Math.sin(a) * r, R() * 42, 0.014 + R() * 0.016, R() < 0.22 ? MANGO : R() < 0.2 ? HOT : DEEP, 0.7];
    },
    [L.gates]: (i) => {
      const core = i % 9 === 8;
      if (core) {
        const s = onSphere(0.36);
        return [...s, 0.013, lit(HOT, s, 0.36), 0.9];
      }
      const k = i % 3;
      const a = R() * TAU;
      const r = 1.2 - k * 0.25 + (R() - 0.5) * 0.08;
      const t = (R() - 0.5) * 0.1;
      const p = [Math.cos(a) * r, Math.sin(a) * r];
      const c = k === 0 ? MANGO : k === 1 ? TEAL : HOT;
      return k === 0 ? [p[0], p[1], t, 0.012, c, 0.6] : k === 1 ? [p[0], t, p[1], 0.012, c, 0.6] : [t, p[0], p[1], 0.012, c, 0.6];
    },
    [L.lattice]: () => {
      const g = 9;
      const c = [0, 0, 0].map(() => Math.floor(R() * g));
      const hit = c[0] === 6 && c[1] === 5 && c[2] >= 5;
      const near = Math.hypot(c[0] - 6, c[1] - 5, c[2] - 6) < 2.1;
      const s = near ? 0.05 : 0.022;
      if (R() < 0.12) {
        const t = R();
        return [lerp(-1.5, 0.52, t) + gauss() * 0.008, lerp(1.4, 0.28, t) + gauss() * 0.008, lerp(1.5, 0.5, t), 0.016, MANGO, 0.9];
      }
      return [((c[0] / (g - 1)) * 2 - 1) * 1.05 + gauss() * s, ((c[1] / (g - 1)) * 2 - 1) * 1.05 + gauss() * s, ((c[2] / (g - 1)) * 2 - 1) * 1.05 + gauss() * s, near ? 0.017 : 0.011, hit || near ? MANGO : DEEP, near ? 1 : 0.65];
    },
    [L.swarm]: () => {
      const q = R();
      if (q < 0.24) {
        const s = onSphere(0.34);
        return [...s, 0.012, lit(HOT, s, 0.34), 0.7];
      }
      const a = AGENTS[Math.floor(R() * 6)];
      if (q < 0.72) {
        const s = onSphere(0.17);
        return [a[0] + s[0], a[1] + s[1], a[2] + s[2], 0.012, lit(MANGO, s, 0.17), 0.9];
      }
      if (q < 0.88) {
        const t = R();
        return [a[0] * t, a[1] * t, a[2] * t, 0.011, TEAL, 0.8];
      }
      const o = R() * TAU;
      return [Math.cos(o) * 1.05, Math.sin(o * 2) * 0.28, Math.sin(o) * 1.05, 0.01, TEAL, 0.6];
    },
    [L.devices]: () => {
      const q = R();
      const ui = R() < 0.42;
      const line = (cx, cy, w, h, z, n, c) => {
        const k = Math.floor(R() * n);
        const len = 0.35 + ((k * 37) % 10) / 18;
        return [cx - w / 2 + R() * w * len, cy + h / 2 - (k + 0.5) * (h / n) + (R() - 0.5) * (h / n) * 0.42, z, 0.012, c, 0.75];
      };
      if (q < 0.5) return ui ? line(-0.15, 0.2, 1.55, 0.95, -0.27, 6, TEAL) : R() < 0.75 ? [...onBox(-0.15, 0.2, -0.3, 1.8, 1.15, 0.05), 0.012, HOT, 0.8] : [...onBox(-0.15, -0.44, 0, 1.95, 0.04, 0.6), 0.012, HOT, 0.7];
      if (q < 0.76) return ui ? line(-0.95, -0.25, 0.55, 0.8, 0.45, 7, MANGO) : [...onBox(-0.95, -0.25, 0.42, 0.7, 0.98, 0.05), 0.012, MANGO, 0.85];
      return ui ? line(0.85, -0.3, 0.33, 0.68, 0.57, 8, HOT) : [...onBox(0.85, -0.3, 0.54, 0.44, 0.88, 0.05), 0.012, MANGO, 0.9];
    },
    [L.comet]: () => {
      if (R() < 0.26) {
        const s = onSphere(0.3 * (R() < 0.6 ? 1 : R()));
        return [s[0] + 1.05, s[1] + 0.42, s[2], 0.013, lit(HOT, s, 0.3), 0.7];
      }
      const t = R() ** 1.4;
      const w = 0.3 * (1 - t * 0.75) + t * 0.12;
      const a = R() * TAU;
      const r = Math.sqrt(R()) * w;
      return [1.05 - t * 2.9, 0.42 - t * 1.15 + Math.cos(a) * r, Math.sin(a) * r, 0.013 * (1 - t * 0.3), t + R() * 0.3 < 0.32 ? HOT : t + R() * 0.45 < 0.72 ? MANGO : TEAL, 0.6 * (1 - t * 0.75)];
    },
    [L.funnel]: () => {
      if (R() < 0.1) return [...onSphere(0.16).map((v, k) => (k === 1 ? v - 1.25 : v)), 0.015, HOT, 1];
      const t = R();
      const r = 0.07 + t ** 2.1 * 1.35;
      const a = Math.floor(R() * 5) * (TAU / 5) + t * 7 + gauss() * 0.22;
      return [Math.cos(a) * r, -1.05 + t * 2.1, Math.sin(a) * r, 0.012, t + R() * 0.3 < 0.62 ? MANGO : TEAL, 0.55];
    },
    [L.galaxy]: () => {
      if (R() < 0.22) return [(R() - 0.5) * 6, (R() - 0.5) * 3.6, (R() - 0.5) * 3, 0.01, DEEP, 0.5];
      const c = CLUSTERS[Math.floor(R() * 4)];
      return [c[0] + gauss() * 0.42, c[1] + gauss() * 0.34, c[2] + gauss() * 0.42, 0.012, c[3], 0.5];
    },
    [L.dust]: () => [(R() - 0.5) * 11, (R() - 0.5) * 7, (R() - 0.5) * 8 - 1, R() < 0.35 ? 0.008 + R() * 0.012 : 0, R() < 0.3 ? MANGO : TEAL, 0.5],
  };

  const texArray = (internal, format, type) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, internal, SIDE, SIDE, LAYERS);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return { t, format, type };
  };
  const posTex = texArray(gl.RGBA32F, gl.RGBA, gl.FLOAT);
  const colTex = texArray(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
  const writeLayer = (layer, make) => {
    const pos = new Float32Array(N * 4);
    const col = new Uint8Array(N * 4);
    for (let i = 0; i < N; i++) {
      const p = make(i);
      pos.set([p[0], p[1], p[2], p[3]], i * 4);
      col.set([p[4][0], p[4][1], p[4][2], p[5] * 255], i * 4);
    }
    [[posTex, pos], [colTex, col]].forEach(([x, data]) => {
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, x.t);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, SIDE, SIDE, 1, x.format, x.type, data);
    });
  };
  Object.entries(SHAPES).forEach(([layer, make]) => writeLayer(Number(layer), make));

  const pixels = (w, h, draw) => {
    const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
    const x = c.getContext("2d", { willReadFrequently: true });
    draw(x);
    return x.getImageData(0, 0, w, h).data;
  };
  const loadImage = (src) =>
    new Promise((ok, no) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = no;
      im.src = src;
    });

  // The portrait: an even grid of particles over the whole frame. It holds no colours and no
  // silhouette, only where each particle sits. The network fills in the rest.
  const makePortrait = (w, h) => {
    const cols = Math.ceil(Math.sqrt((N * w) / h));
    const rows = Math.floor(N / cols);
    const order = Uint32Array.from({ length: N }, (_, i) => i);
    for (let i = N - 1; i > 0; i--) {
      const j = Math.floor(R() * (i + 1));
      const t = order[i];
      order[i] = order[j];
      order[j] = t;
    }
    writeLayer(L.portrait, (n) => {
      const k = order[n] % (cols * rows);
      const u = ((k % cols) + 0.5 + (R() - 0.5) * 0.5) / cols;
      const v = (Math.floor(k / cols) + 0.5 + (R() - 0.5) * 0.5) / rows;
      const ex = (u - 0.52) / 0.33;
      const ey = (v - 0.36) / 0.4;
      const bulge = Math.sqrt(Math.max(0, 1 - ex * ex - ey * ey));
      // The photo's cropped edges crumble into loose dust
      const c = Math.max(clamp((v - 0.8) / 0.2), clamp((Math.abs(u - 0.5) - 0.36) / 0.14)) ** 1.6;
      const s = c * 0.32;
      const [U, V] = [Math.round(u * 65535), Math.round((1 - v) * 65535)];
      return [(u - 0.52) * 1.84 + gauss() * s, (0.5 - v) * 2 + gauss() * s * 0.7, bulge * 0.36 + 0.02 + gauss() * s, 0.0125 * FILL * (1 - c * 0.45), [U >> 8, U & 255, V >> 8], (V & 255) / 255];
    });
  };

  const makeName = () => {
    const wide = innerWidth > innerHeight;
    const lines = wide ? ["VINCE AARON", "GENODIPA"] : ["VINCE", "AARON", "GENODIPA"];
    const w = 900;
    const size = wide ? 200 : 235;
    const h = lines.length * size * 0.9 + 30;
    const d = pixels(w, h, (x) => {
      x.fillStyle = "#fff";
      x.textAlign = "center";
      x.textBaseline = "alphabetic";
      lines.forEach((t, i) => {
        x.font = `800 ${size}px Archivo, sans-serif`;
        const m = x.measureText(t).width;
        x.save();
        x.translate(w / 2, size * 0.8 + i * size * 0.9);
        x.scale(Math.min(1.15, (w - 20) / m), 1);
        x.fillText(t, 0, 0);
        x.restore();
      });
    });
    const inside = [];
    for (let y = 1; y < h - 1; y += 1) for (let x = 1; x < w - 1; x += 1) if (d[(y * w + x) * 4 + 3] > 128) inside.push(x, y);
    writeLayer(L.name, () => {
      const k = Math.floor(R() * (inside.length / 2)) * 2;
      const x = inside[k];
      const y = inside[k + 1];
      const front = R() < 0.7;
      return [(x / w - 0.5) * 2, (0.5 - y / h) * 2 * (h / w), front ? 0.05 : -R() * 0.22, 0.006 * FILL, front ? (R() < 0.75 ? MANGO : HOT) : DEEP, front ? 0.85 : 0.5];
    });
  };

  /* ================================================================ Stops
     Where the flight is at each point of the page. Every key eases to the next stop.
     k     particle shape          x y s   its place and size      rx ry  its rotation
     sw    how far it sways        dim     particle brightness     solid  1 = covers what is behind
     bh    black hole opacity      bd bi br distance, tilt, roll   bx by  its place on screen
     hz    sunrise, 0 to 1         wh      white-out, 0 to 1       st     star brightness
     sc    product screens         gt      approval gates          wp     star streaks
     dr    how much of the sky is dreamed by the network
     nr    neurons on show         fl      0 = halo, 1 = walls    fz     how deep into the layers */
  const REST = { k: L.dust, x: 0, y: 0, s: 1, rx: 0, ry: 0, sw: 0.15, dim: 0.6, solid: 0, bh: 0, bd: 9, bi: 0.12, br: 0, bx: 0, by: 0, hz: 0, wh: 0, st: 1, sc: 0, gt: 0, wp: 0, dr: 0.34, nr: 0, fl: 0, fz: 0 };
  const probs = $$(".problem");
  const FACE = { x: 1.98, y: -0.42, s: 1.9, sw: 0.2, dim: 1, solid: 1, st: 0.7, dr: 0.46, nr: 1 };
  const PLAN = [
    [".hero", 0, 0, 0, { k: L.portrait, ...FACE }],
    [".hero", 0.03, 0, 0, { k: L.portrait, ...FACE }],
    // Into the left eye
    [".hero", 0.135, 0, 0, { k: L.portrait, x: -1.35, y: -2.35, s: 7.2, sw: 0.02, dim: 1, solid: 1, dr: 0.7, nr: 1, fl: 0.75, wp: 0.12 }],
    [".hero", 0.18, 0, 0, { k: L.dust, s: 1, dim: 0.7, dr: 0.5, nr: 1, fl: 1, fz: 0, wp: 0.12 }],
    // Through the three layers
    [".hero", 0.47, 0, 0, { k: L.dust, s: 1, dim: 0.7, dr: 0.55, nr: 1, fl: 1, fz: 37, wp: 0.3, ry: 1 }],
    [".hero", 0.53, 0, 0, { k: L.disk, s: 1.7, rx: 0.42, ry: 1.4, sw: 0, dim: 0.5, bh: 1, bd: 11, bi: 0.34, br: -0.32, dr: 0.8, fl: 1, fz: 44 }],
    [".hero", 0.64, 0, 0, { k: L.disk, s: 2.3, rx: 0.2, ry: 3, sw: 0, dim: 0.35, bh: 1, bd: 6.4, bi: 0.16, br: 0.12, wp: 0.3, dr: 0.8 }],
    [".hero", 0.755, 0, 0, { k: L.tunnel, sw: 0, dim: 0.9, bh: 1, bd: 3.4, bi: 0.06, br: 0.5, wp: 1, wh: 0.12 }],
    [".hero", 0.82, 0, 0, { k: L.tunnel, sw: 0, dim: 1, bh: 0.6, bd: 2.6, bi: 0.03, br: 0.8, wp: 1, wh: 1 }],
    [".logos", 1, 0.44, 0, { k: L.tunnel, sw: 0, dim: 1, wh: 1, x: 1.9, gt: 1 }],
    ["#ai-sdlc", 0, 0.12, 0, { k: L.tunnel, sw: 0, dim: 0.8, x: 1.9, gt: 1, wh: 0 }],
    [".sdlc", 0, 0.86, 0, { k: L.tunnel, sw: 0, dim: 0.8, x: 1.9, gt: 1 }],
    [".sdlc", 0, 0.6, 0, { k: L.tunnel, sw: 0, dim: 0.8, x: 1.9, gt: 1 }],
    ["#ai-sdlc", 1, 0.85, 0, { k: L.tunnel, sw: 0, dim: 0.8, x: 1.9, gt: 1 }],
    ["#solutions", 0, 0.35, 0, { k: L.dust, dim: 0.55 }],
    ...[L.gates, L.lattice, L.swarm, L.devices, L.comet, L.funnel].map((k, i) => [
      probs[i], 0.5, 0.5, 0.17,
      { k, x: 1.95, y: 0, s: [1.25, 1.02, 1.2, 1.12, 1.2, 1.15][i], rx: [0.35, 0.35, 0.4, 0.12, 0, 0.3][i], ry: [0.5, 0.7, 0, -0.45, -0.2, 0][i], sw: 0.35, dim: 0.85 },
    ]),
    ["#case-studies", 0, 0.3, 0, { k: L.galaxy, s: 1.35, dim: 0.85, sw: 0.3, ry: 0.4 }],
    [".cases", 0, 0.7, 0, { k: L.galaxy, s: 1.7, dim: 0.2, sw: 0.3, ry: 0 }],
    ["#case-studies", 1, 0.7, 0, { k: L.galaxy, s: 2.1, dim: 0.2, sw: 0.3, ry: -0.8 }],
    ["#products", 0, 0.5, 0, { k: L.dust, dim: 0.8, wp: 0.25 }],
    ["#products", 0, 0.1, 0, { k: L.dust, dim: 0.7, sc: 1 }],
    ["#products", 1, 0.95, 0, { k: L.dust, dim: 0.7, sc: 1, ry: 1.2 }],
    ["#products", 1, 0.55, 0, { k: L.dust, dim: 0.5, ry: 1.3, hz: 0.05 }],
    ["#experience", 0.4, 0.5, 0, { k: L.dust, dim: 0.4, hz: 0.32, ry: 1.7 }],
    ["#client-work", 0, 0.5, 0, { k: L.dust, dim: 0.4, hz: 0.46, st: 0.8, ry: 2 }],
    ["#client-work", 0.6, 0.5, 0, { k: L.dust, dim: 0.3, hz: 0.6, st: 0.6, ry: 2.2 }],
    ["#about", 0, 0.42, 0, { k: L.dust, dim: 0, hz: 1, st: 0, ry: 2.4 }],
    ["#about", 1, 0.75, 0, { k: L.dust, dim: 0, hz: 1, st: 0, ry: 2.4 }],
    ["#contact", 0, 0.25, 0, { k: L.dust, dim: 0.35, bh: 1, bd: 12, bi: 0.22, br: -0.45, bx: 0.95, by: 0.35 }],
    ["#contact", 1, 1, 0, { k: L.dust, dim: 0.4, bh: 1, bd: 11, bi: 0.2, br: -0.3, bx: 0.5, by: 0.2 }],
    [".footer", 1, 1.12, 0, { k: L.name, s: 3.3, y: 0.15, dim: 1, solid: 0.8, sw: 0.16, bh: 0.28, bd: 9, bi: 0.07, br: -0.1, by: 0.1 }],
    [".footer", 1, 1, 0, { k: L.name, s: 3.3, y: 0.15, dim: 1, solid: 0.8, sw: 0.16, bh: 0.28, bd: 8.6, bi: 0.07, br: -0.1, by: 0.1 }],
  ];

  let stops = [];
  let vw, vh, asp, W, H, quality = 1;
  const screenEls = $$("[data-screen]");
  let screenY = [];
  const pageTop = (el) => {
    let y = 0;
    for (let e = el; e; e = e.offsetParent) y += e.offsetTop;
    return y;
  };

  function measure() {
    const tall = asp < 1;
    stops = [];
    PLAN.forEach(([sel, frac, anchor, hold, p]) => {
      const el = typeof sel === "string" ? $(sel) : sel;
      if (!el) return;
      const v = { ...REST, ...p };
      if (tall) {
        if (v.k === L.portrait && v.s < 5) Object.assign(v, { x: 0, y: -0.74, s: 1.12 });
        else if (v.k === L.name) Object.assign(v, { s: Math.min(3.3, asp * 2.28), y: 0.75 });
        else if (v.gt) Object.assign(v, { x: 0, y: 1.05, s: 0.56, gt: anchor === 0.6 || sel === "#ai-sdlc" && frac === 1 ? 1 : 0.12 });
        else if (v.x && v.s < 5) Object.assign(v, { x: 0, y: 1.02, s: v.s * 0.72 });
        if (v.k === L.disk && v.bh) v.bx = 0;
        if (sel === "#contact") v.bh = 0.4;
      } else if (v.x && v.s < 5) {
        const k = clamp(asp / 1.6, 0.7, 1.12);
        v.x *= k;
        v.bx *= k;
        if (asp < 1.5) v.s *= 0.86;
      }
      if (v.k === L.name && !tall) v.s = Math.min(3.3, asp * 2.0);
      const y = pageTop(el) + el.offsetHeight * frac - vh * anchor;
      if (hold) stops.push({ y: y - vh * hold, v }, { y: y + vh * hold, v });
      else stops.push({ y, v });
    });
    for (let i = 1; i < stops.length; i++) stops[i].y = Math.max(stops[i].y, stops[i - 1].y + 1);
    screenY = screenEls.map((el) => pageTop(el) + el.offsetHeight / 2);
    dom.measure();
  }

  function sample(y) {
    let i = 0;
    while (i < stops.length - 2 && stops[i + 1].y <= y) i++;
    const a = stops[i];
    const b = stops[i + 1];
    const m = clamp((y - a.y) / (b.y - a.y));
    const e = ease(m);
    const s = { a: a.v.k, b: b.v.k, m: a.v.k === b.v.k ? 0 : m };
    for (const key in REST) if (key !== "k") s[key] = lerp(a.v[key], b.v[key], e);
    return s;
  }

  /* ================================================================ Targets */
  const target = (filter = gl.LINEAR) => {
    const t = gl.createTexture();
    const f = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, t);
    [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
    return { t, f, w: 0, h: 0 };
  };
  const sizeTarget = (r, w, h) => {
    r.w = Math.max(1, Math.round(w));
    r.h = Math.max(1, Math.round(h));
    gl.bindTexture(gl.TEXTURE_2D, r.t);
    if (hdr) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, r.w, r.h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, r.w, r.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, r.f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, r.t, 0);
  };
  const skyRT = target();
  const sceneRT = target();
  const mips = Array.from({ length: 6 }, () => target());

  function resize() {
    // The canvas is sized by CSS to the large viewport, so a phone's address bar doesn't resize it
    vw = canvas.clientWidth;
    vh = innerHeight;
    asp = vw / canvas.clientHeight;
    const dpr = Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75) * quality;
    W = Math.round(vw * dpr);
    H = Math.round(canvas.clientHeight * dpr);
    canvas.width = W;
    canvas.height = H;
    sizeTarget(sceneRT, W, H);
    const k = Math.min(0.6, 720 / H) * (quality < 0.8 ? 0.75 : 1);
    sizeTarget(skyRT, W * k, H * k);
    mips.forEach((m, i) => sizeTarget(m, W / 2 ** (i + 1), H / 2 ** (i + 1)));
    measure();
  }

  /* ================================================================ Maths */
  const mul = (a, b) => {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  };
  const model = (x, y, z, s, rx, ry, rz = 0) => {
    const [cx, sx, cy, sy, cz, sz] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
    const rotX = [1, 0, 0, 0, 0, cx, sx, 0, 0, -sx, cx, 0, 0, 0, 0, 1];
    const rotY = [cy, 0, -sy, 0, 0, 1, 0, 0, sy, 0, cy, 0, 0, 0, 0, 1];
    const rotZ = [cz, sz, 0, 0, -sz, cz, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const m = mul(mul(rotX, rotY), rotZ);
    for (let i = 0; i < 12; i++) m[i] *= s;
    m[12] = x;
    m[13] = y;
    m[14] = z;
    return m;
  };
  const FOV = 1 / Math.tan(Math.PI / 8);
  const CAM = 6;
  const viewProj = (mx, my) => {
    const n = 0.1;
    const f = 80;
    const P = [FOV / asp, 0, 0, 0, 0, FOV, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0];
    const V = model(0, 0, -CAM, 1, my * 0.045, mx * 0.06);
    return mul(P, V);
  };

  /* ================================================================ Input */
  const mouse = { x: 0, y: 0, tx: 0, ty: 0, f: 0, sx: 9, sy: 9 };
  const shock = { t: 9, x: 0, y: 0, a: 0 };
  let flash = 0;
  const boom = (x, y, a = 1) => Object.assign(shock, { t: 0, x, y, a });
  addEventListener("pointermove", (e) => {
    mouse.tx = (e.clientX / vw) * 2 - 1;
    mouse.ty = 1 - (e.clientY / vh) * 2;
    if (e.pointerType === "mouse") mouse.f = 1;
  }, { passive: true });
  document.addEventListener("pointerleave", () => (mouse.f = 0));
  addEventListener("pointerdown", (e) => {
    if (e.target.closest("a, button, summary, input, iframe, .sites, dialog")) return;
    if (onFace(e)) return mind.hold(true);
    boom((e.clientX / vw) * 2 - 1, 1 - (e.clientY / vh) * 2);
  }, { passive: true });

  ["pointerup", "pointercancel", "blur"].forEach((t) => addEventListener(t, () => mind.hold(false)));
  const onFace = (e) => {
    if (sy > vh * 0.2 || !mind.alive) return false;
    const k = (vh / 2) * (FOV / CAM);
    const s = sample(sy);
    const dx = (e.clientX - vw / 2) / k - s.x;
    const dy = -(e.clientY - vh / 2) / k - (s.y + 0.22 * s.s);
    return (dx / (0.75 * s.s)) ** 2 + (dy / (0.85 * s.s)) ** 2 < 1;
  };

  /* ================================================================ The mind
     js/mind.js trains the network in a worker and posts its weights here. They are packed
     into 4 by 4 blocks so the GPU can run all 48 neurons of a layer as 12 small pictures. */
  const HID = 48;
  const mind = (() => {
    const M = { alive: false, params: 0, step: 0, loss: 1, resting: false, hurt: 0, cut: 0, fresh: false, seed: (Math.random() * 0xffffff) >>> 0, listeners: [], held: false };
    let worker = null;
    let waves = null;
    const blocks = [[8, 12], [12, 12], [12, 12], [12, 1]].map(([i, o]) => ({ i, o, w: Array.from({ length: o }, () => new Float32Array(192)), b: new Float32Array(o * 4) }));
    const pack = (msg) => blocks.forEach((B, l) => {
      const O = B.o * 4;
      const w = msg.w[l];
      B.b.set(msg.b[l]);
      for (let og = 0; og < B.o; og++) for (let ig = 0; ig < B.i; ig++) for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) B.w[og][ig * 16 + c * 4 + r] = w[(ig * 4 + c) * O + og * 4 + r];
    });

    // The strongest real connections, drawn as threads of light
    const PER = small ? 90 : 220;
    const linkTex = target(gl.NEAREST);
    const linkData = new Float32Array(PER * 3 * 4);
    let drawn = 0;
    const pickLinks = (msg) => {
      if (drawn++ % 25) return;
      [1, 2].forEach((l, row) => {
        const w = msg.w[l];
        const top = [...w.keys()].sort((a, b) => Math.abs(w[b]) - Math.abs(w[a]));
        for (let k = 0; k < PER; k++) {
          const n = top[k];
          linkData.set([(l - 1) * HID + Math.floor(n / HID), l * HID + (n % HID), w[n], ((n * 0.6180339) % 1)], (row * PER + k) * 4);
        }
      });
      for (let k = 0; k < PER; k++) {
        const n = (k * 7) % HID;
        linkData.set([2 * HID + n, -1, msg.w[3][n * 4 + (k % 3)] || 0.3, (k * 0.6180339) % 1], (2 * PER + k) * 4);
      }
      gl.bindTexture(gl.TEXTURE_2D, linkTex.t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, PER * 3, 1, 0, gl.RGBA, gl.FLOAT, linkData);
    };

    const bank = (w, h) => {
      const b = { w, h, layers: [target(), target(), target()], out: target() };
      b.layers.forEach((r) => sizeTarget(r, w * 4, h * 3));
      sizeTarget(b.out, w, h);
      return b;
    };
    const face = bank(small ? 144 : 240, small ? 156 : 261);
    face.layers.forEach((r) => {
      gl.bindTexture(gl.TEXTURE_2D, r.t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
    });
    const sky = bank(small ? 120 : 256, small ? 120 : 176);
    gl.bindTexture(gl.TEXTURE_2D, sky.out.t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);

    function run(b, at, drift, dream) {
      const u = brain.u;
      gl.useProgram(brain.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(u.uPrev, 0);
      gl.uniform2i(u.uTile, b.w, b.h);
      gl.uniform4fv(u.uAt, at);
      gl.uniform1f(u.uDrift, drift);
      gl.uniform1f(u.uT, time);
      gl.uniform4fv(u["uWave[0]"], waves);
      for (let l = 0; l < 4; l++) {
        const r = l < 3 ? b.layers[l] : b.out;
        gl.bindFramebuffer(gl.FRAMEBUFFER, r.f);
        if (l) gl.bindTexture(gl.TEXTURE_2D, b.layers[l - 1].t);
        else gl.bindTexture(gl.TEXTURE_2D, null);
        gl.uniform1i(u.uMode, l === 0 ? 0 : l < 3 ? 1 : dream ? 3 : 2);
        for (let g = 0; g < blocks[l].o; g++) {
          const x = (g % 4) * b.w;
          const y = Math.floor(g / 4) * b.h;
          gl.viewport(x, y, b.w, b.h);
          gl.uniform2i(u.uOrg, x, y);
          gl.uniform1i(u.uIdx, g);
          gl.uniform4fv(u.uB, blocks[l].b.subarray(g * 4, g * 4 + 4));
          gl.uniformMatrix4fv(u["uW[0]"], false, blocks[l].w[g]);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
      }
    }

    Object.assign(M, {
      face, sky, linkTex, links: PER * 3,
      birth(photo) {
        try {
          worker = new Worker("js/mind.js");
        } catch (e) {
          return console.warn("[mind] no worker:", e);
        }
        worker.onerror = (e) => console.warn("[mind]", e.message);
        worker.onmessage = ({ data }) => {
          if (data.type === "born") {
            waves = data.waves;
            M.params = data.params;
          } else if (data.type === "weights") {
            pack(data);
            pickLinks(data);
            Object.assign(M, { alive: true, step: data.step, loss: data.loss, resting: data.resting, fresh: true });
          } else if (data.type === "wounded") M.cut += data.hit;
          else if (data.type === "probe") M.onprobe?.(data.fire);
          M.listeners.forEach((f) => f(data.type));
        };
        worker.postMessage({ type: "born", photo, seed: M.seed, rest: small ? 20 : 2 });
      },
      hold(on) {
        M.held = on && M.alive;
        if (M.held) M.next = 0;
      },
      wound(force) {
        if (!M.alive) return;
        M.hurt = 1;
        M.cut = M.resting || M.hurt < 0.1 ? 0 : M.cut;
        worker.postMessage({ type: "wound", force });
      },
      awake(on) {
        if (M.awakeNow === on || !worker) return;
        M.awakeNow = on;
        worker.postMessage({ type: "awake", awake: on });
      },
      probe(x, y) {
        if (M.alive) worker.postMessage({ type: "probe", x, y });
      },
      // Runs the network on the GPU: the face when it has learned something, the sky every frame
      frame(dt, s) {
        if (!M.alive || !waves) return;
        if (M.held) {
          M.next -= dt;
          if (M.next <= 0) {
            M.next = 0.13;
            M.wound(0.035);
            boom(mouse.tx, mouse.ty, 0.2);
          }
        }
        M.hurt *= Math.exp(-dt * 1.5);
        gl.disable(gl.BLEND);
        if ((M.fresh || M.hurt > 0.02) && (s.nr > 0 || s.a === L.portrait || s.b === L.portrait)) {
          run(face, [0, 0, 1, 0], M.hurt * 0.9, false);
          face.layers.forEach((r) => {
            gl.bindTexture(gl.TEXTURE_2D, r.t);
            gl.generateMipmap(gl.TEXTURE_2D);
          });
          M.fresh = false;
        }
        if (s.dr > 0.005 || s.sc > 0.01) run(sky, [Math.cos(time * 0.021) * 0.7, Math.sin(time * 0.017) * 0.7 + sy / vh / 40, 1.15, Math.sin(time * 0.013) * 0.9], 0.85, true);
      },
      // The portrait as this visitor's network sees it, on a card they can keep
      keep() {
        if (!M.alive) return;
        const w = 860;
        const h = Math.round((w * 702) / 646);
        const big = bank(w, h);
        run(big, [0, 0, 1, 0], 0, false);
        const raw = hdr ? new Float32Array(w * h * 4) : new Uint8Array(w * h * 4);
        gl.bindFramebuffer(gl.FRAMEBUFFER, big.out.f);
        gl.readPixels(0, 0, w, h, gl.RGBA, hdr ? gl.FLOAT : gl.UNSIGNED_BYTE, raw);
        [...big.layers, big.out].forEach((r) => (gl.deleteTexture(r.t), gl.deleteFramebuffer(r.f)));
        const c = Object.assign(document.createElement("canvas"), { width: 1080, height: 1350 });
        const x = c.getContext("2d");
        const im = new ImageData(w, h);
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
          const a = ((h - 1 - j) * w + i) * 4;
          const b = (j * w + i) * 4;
          for (let k = 0; k < 3; k++) im.data[b + k] = raw[a + k] * (hdr ? 255 : 1) + [2, 8, 7][k];
          im.data[b + 3] = 255;
        }
        const t = Object.assign(document.createElement("canvas"), { width: w, height: h });
        t.getContext("2d").putImageData(im, 0, 0);
        x.fillStyle = "#020807";
        x.fillRect(0, 0, 1080, 1350);
        x.drawImage(t, 110, 90);
        x.fillStyle = "#ffb61a";
        x.font = "800 76px Archivo, sans-serif";
        x.fillText("Vince Aaron Genodipa", 110, 1140);
        x.fillStyle = "#eef5f0";
        x.font = "500 30px Archivo, sans-serif";
        x.fillText(`As learned by network ${M.name}, ${M.step.toLocaleString("en")} steps after it was born.`, 110, 1194);
        x.fillText(`${M.params.toLocaleString("en")} numbers. No two visits grow the same one.`, 110, 1238);
        c.toBlob((b) => {
          const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(b), download: `vince-by-network-${M.name}.png` });
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        }, "image/png");
      },
    });
    M.name = M.seed.toString(16).toUpperCase().padStart(6, "0");
    return M;
  })();

  /* The gates follow the real state of the pipeline demo in main.js */
  const G = { want: 0, at: 0, v: 0, open: [0, 0, 0], done: [false, false, false], wait: 0, sun: 0, glow: 0 };
  const STAGE_AT = [-0.35, 0.5, 0.86, 1.25, 1.5, 1.75, 1.9, 2.5, 3];
  addEventListener("sdlc", ({ detail: { type, i } }) => {
    if (type === "run") {
      G.want = STAGE_AT[i];
      G.wait = -1;
    } else if (type === "wait") {
      G.want = G.wait = i;
    } else if (type === "approve") {
      G.done[i] = true;
      boom(asp < 1 ? 0 : 0.42, asp < 1 ? 0.4 : 0, 1.2);
      flash = 0.35;
    } else if (type === "rewind") {
      G.sun = 0;
      G.done = G.done.map((d, g) => d && g < i);
    } else if (type === "release") {
      flash = 1;
      G.sun = 1;
      boom(0, 0, 1.6);
    }
  });

  /* ================================================================ Page choreography */
  const dom = (() => {
    const split = (h) => {
      const text = h.textContent.replace(/\s+/g, " ").trim();
      let n = 0;
      const art = text.split(" ").map((w) => `<span class="w">${[...w].map((c) => `<span class="c" style="--n:${n++}">${c}</span>`).join("")}</span>`).join(" ");
      h.innerHTML = `<span class="sr">${text}</span><span aria-hidden="true" class="art">${art}</span>`;
    };
    $$(".section__title, .contact__title").forEach(split);

    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add("is-in");
      io.unobserve(e.target);
    }), { rootMargin: "0px 0px -20% 0px" });
    $$(".section__head, .contact__title, .role, .wins, .case, .case-row, .about__copy, .about__portrait, .contact__form, .faq, .sdlc").forEach((el) => {
      el.classList.add("rise");
      io.observe(el);
    });

    // Numbers count up when their row arrives
    const io2 = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      io2.unobserve(e.target);
      const el = e.target;
      const [, pre, num, post2] = el.textContent.match(/^(\D*)(\d+)(.*)$/);
      const t0 = performance.now();
      const step = (t) => {
        const p = clamp((t - t0) / 1400);
        el.textContent = pre + Math.round(num * (1 - (1 - p) ** 4)) + post2;
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }), { threshold: 0.6 });
    $$(".wins dd").forEach((el) => io2.observe(el));

    // Light follows the pointer across glass
    addEventListener("pointermove", (e) => {
      const g = e.target.closest?.(".glass, .chat, .vecspace, .decision, .case-row, .site");
      if (!g) return;
      const r = g.getBoundingClientRect();
      g.style.setProperty("--gx", `${e.clientX - r.left}px`);
      g.style.setProperty("--gy", `${e.clientY - r.top}px`);
    }, { passive: true });

    // Lines that rush past the camera while the hero falls into the black hole
    const hero = $(".hero");
    const stage = $(".hero__stage");
    const copy = $(".hero__copy");
    const waiting = $(".waiting");
    const beats = document.createElement("div");
    beats.className = "beats";
    beats.setAttribute("aria-hidden", "true");
    beats.innerHTML = ["That wasn't a photo of me.", "It was <b data-params>6,484</b> numbers, learning my face.", "They knew nothing until you got here.", "I build AI that ships.", "And a person holds every gate."].map((t) => `<p>${t}</p>`).join("");
    stage.append(beats);
    const BEATS = [...beats.children].map((el, i) => ({ el, at: [0.235, 0.36, 0.48, 0.66, 0.785][i] }));

    // What the network is doing, next to the face it is learning
    const panel = document.createElement("div");
    panel.className = "mind";
    panel.innerHTML = `
      <p class="mind__state" role="status">Waking up</p>
      <canvas width="440" height="96" aria-hidden="true"></canvas>
      <p class="mind__facts"><span>Step <b data-step>0</b></span><span>Off by <b data-off>100%</b></span></p>
      <p class="mind__help">A neural network is learning my face on your device, from zero. Hold my face to hurt it.</p>
      <div class="mind__actions"><button type="button" data-hurt>Hurt it</button><button type="button" data-keep>Keep this one</button></div>`;
    stage.append(panel);
    const plot = $("canvas", panel).getContext("2d");
    const state = $(".mind__state", panel);
    const trace = [];
    const tell = (t) => state.textContent !== t && (state.textContent = t);
    const footNote = document.createElement("p");
    footNote.className = "grown";
    footNote.innerHTML = `<span></span> <button type="button" data-keep>Keep its portrait of me</button>`;
    $(".footer__inner").before(footNote);
    let painted = 0;
    mind.listeners.push((type) => {
      if (type === "born") $("[data-params]", beats).textContent = mind.params.toLocaleString("en");
      if (type !== "weights") return;
      const off = Math.sqrt(mind.loss);
      trace.push(off);
      if (trace.length > 440) trace.splice(0, trace.length - 440);
      const now = performance.now();
      if (now - painted < 90) return;
      painted = now;
      $("[data-step]", panel).textContent = mind.step.toLocaleString("en");
      $("[data-off]", panel).textContent = `${(off * 100).toFixed(1)}%`;
      tell(mind.hurt > 0.12 ? `You broke ${mind.cut.toLocaleString("en")} connections` : off > 0.075 && mind.cut ? "Healing" : off > 0.075 ? "Learning my face" : off > 0.045 ? "It knows me now" : mind.resting ? "It remembers me" : "Getting the details");
      if (off < 0.05 && mind.hurt < 0.05) mind.cut = 0;
      footNote.firstElementChild.textContent = `Network ${mind.name} was born when you arrived and learned my face in ${mind.step.toLocaleString("en")} steps. Nobody else will ever have it.`;
      plot.clearRect(0, 0, 440, 96);
      plot.beginPath();
      trace.forEach((v, i) => {
        const y = 92 - clamp((Math.log10(v) + 1.6) / 1.35) * 86;
        i ? plot.lineTo(440 - trace.length + i, y) : plot.moveTo(440 - trace.length, y);
      });
      plot.lineWidth = 3;
      plot.strokeStyle = mind.hurt > 0.12 ? "#ff6a3d" : "#ffb61a";
      plot.stroke();
    });
    $("[data-hurt]", panel).addEventListener("click", () => {
      mind.wound(0.11);
      const k = (FOV / CAM) * 0.5;
      boom(((FACE.x * k) / asp) * 2 * (asp < 1 ? 0 : 1), 0.1, 1.1);
    });
    [panel, footNote].forEach((p) => $("[data-keep]", p).addEventListener("click", () => mind.keep()));

    // Client sites on a ring you can spin
    const ring = $(".sites");
    const cards = $$(".site", ring);
    const spin = { a: 0, v: 0, drag: null, moved: 0 };
    let radius = 600;
    cards.forEach((c, i) => {
      c.style.setProperty("--a", `${(i * 360) / cards.length}deg`);
      c.addEventListener("focusin", () => {
        if (!c.querySelector(":focus-visible")) return;
        spin.a = -(i * 360) / cards.length - ringScroll;
        spin.v = 0;
      });
    });
    let ringScroll = 0;
    ring.addEventListener("pointerdown", (e) => {
      spin.drag = e.clientX;
      spin.moved = 0;
    });
    addEventListener("pointermove", (e) => {
      if (spin.drag === null) return;
      const d = e.clientX - spin.drag;
      spin.drag = e.clientX;
      spin.moved += Math.abs(d);
      spin.v = d * 0.16;
      spin.a += spin.v;
    }, { passive: true });
    ["pointerup", "pointercancel"].forEach((t) => addEventListener(t, () => (spin.drag = null)));
    ring.addEventListener("click", (e) => spin.moved > 8 && e.preventDefault(), true);
    ring.addEventListener("dragstart", (e) => e.preventDefault());

    // Files fly out of the gate as each stage finishes
    const field = document.createElement("div");
    field.className = "files";
    field.setAttribute("aria-hidden", "true");
    $("#ai-sdlc")?.append(field);
    addEventListener("sdlc", ({ detail }) => {
      if (detail.type !== "files" || !detail.live) return;
      detail.files.forEach((f, k) => {
        const b = document.createElement("b");
        b.textContent = f;
        const a = R() * TAU;
        b.style.setProperty("--dx", `${Math.cos(a) * 34}vw`);
        b.style.setProperty("--dy", `${Math.sin(a) * 34}vh`);
        b.style.animationDelay = `${k * 130}ms`;
        b.addEventListener("animationend", () => b.remove());
        field.append(b);
      });
    });

    const items = probs.map((el) => ({ el: el.firstElementChild, box: el }));
    const products = screenEls.map((el) => ({ el: $(".product__body", el) || el, box: el }));
    const timeline = $(".timeline");
    const bar = $("[data-progress]");
    const m = { heroH: 1, items: [], ring: [0, 1], tl: [0, 1], page: 1 };
    return {
      measure() {
        m.heroH = hero.offsetHeight - vh;
        m.items = [...items, ...products].map((o) => ({ el: o.el, y: pageTop(o.box) + o.box.offsetHeight / 2 }));
        m.ring = [pageTop(ring), ring.offsetHeight];
        m.tl = [pageTop(timeline), timeline.offsetHeight];
        m.page = root.scrollHeight - vh;
        const w = cards[0].offsetWidth;
        radius = (w / 2 / Math.tan(Math.PI / cards.length)) * 1.12;
        ring.style.setProperty("--r", `${radius}px`);
      },
      frame(y, vel, dt) {
        bar?.style.setProperty("transform", `scaleX(${clamp(y / m.page)})`);
        const p = y / m.heroH; // 0 to 1 while the hero is pinned
        if (p < 1.2) {
          const out = clamp(p / 0.13);
          copy.style.transform = `perspective(900px) translate3d(${-out * 12}vw,0,${out * out * 620}px) rotateY(${out * 24}deg)`;
          copy.style.opacity = clamp(1 - out * 1.5);
          copy.style.visibility = out > 0.7 ? "hidden" : "";
          stage.style.setProperty("--shade", clamp(1 - out * 1.8));
          panel.style.opacity = clamp(1 - out * 2.4);
          panel.style.visibility = out > 0.4 ? "hidden" : "";
          waiting.style.transform = `translateY(${clamp(out * 1.6) * 110}%)`;
          waiting.style.visibility = out > 0.7 ? "hidden" : "";
          BEATS.forEach(({ el, at }) => {
            const t = (p - at) / 0.064; // -1 arriving, 0 readable, 1 past the camera
            const on = t > -1 && t < 1;
            el.style.visibility = on ? "visible" : "hidden";
            if (!on) return;
            const z = t < 0 ? -1400 * t * t : 760 * t ** 3;
            el.style.transform = `translate3d(-50%,-50%,${z}px)`;
            el.style.opacity = clamp((1 - Math.abs(t)) * 2.4);
          });
        }
        m.items.forEach(({ el, y: iy }) => {
          const t = (iy - y - vh / 2) / vh;
          if (Math.abs(t) > 1.1) return;
          const a = Math.sign(t) * Math.max(0, Math.abs(t) - 0.12);
          el.style.transform = `perspective(1100px) translate3d(0,0,${-Math.abs(a) * 420}px) rotateX(${-a * 62}deg)`;
          el.style.opacity = clamp(1.15 - Math.abs(a) * 2.2, 0.0, 1);
        });
        if (y + vh > m.ring[0] && y < m.ring[0] + m.ring[1]) {
          if (spin.drag === null) {
            spin.a += spin.v * dt * 60;
            spin.v *= Math.exp(-dt * 2.6);
          }
          ringScroll = ((m.ring[0] - y) / vh) * 95;
          ring.style.setProperty("--spin", `${spin.a + ringScroll}deg`);
          const total = spin.a + ringScroll;
          cards.forEach((c, i) => {
            const f = Math.cos(((i * 360) / cards.length + total) * (Math.PI / 180));
            c.style.setProperty("--lit", clamp(0.5 + f * 0.6, 0.12, 1).toFixed(3));
            c.classList.toggle("is-back", f < 0.1);
          });
        }
        timeline.style.setProperty("--p", clamp((y + vh * 0.62 - m.tl[0]) / m.tl[1]));
      },
    };
  })();

  /* ================================================================ Draw */
  const screenTex = screenEls.map((el) => {
    const s = { t: gl.createTexture(), ready: false, asked: false, src: el.dataset.screen };
    return s;
  });
  const loadScreens = () =>
    screenTex.forEach((s) => {
      if (s.asked) return;
      s.asked = true;
      loadImage(s.src).then((im) => {
        gl.bindTexture(gl.TEXTURE_2D, s.t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const an = gl.getExtension("EXT_texture_filter_anisotropic");
        if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
        s.ready = true;
      }, () => {});
    });

  const into = (r) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, r ? r.f : null);
    gl.viewport(0, 0, r ? r.w : W, r ? r.h : H);
  };
  const bind = (unit, tex, kind = gl.TEXTURE_2D) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(kind, tex);
  };
  const quad = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

  let sy = scrollY;
  let last = 0;
  let time = 0;
  let travel = 0;
  let warp = 0;
  let vel = 0;
  let intro = scrollY < innerHeight * 0.3 ? 0 : 1;
  let portraitReady = false;

  function draw(dt) {
    const target2 = scrollY;
    const prev = sy;
    sy += (target2 - sy) * (1 - Math.exp(-dt * 10));
    if (Math.abs(target2 - sy) < 0.3) sy = target2;
    if (Math.abs(target2 - sy) > vh * 4) sy = target2 - Math.sign(target2 - sy) * vh * 1.5; // long jumps from links
    vel = lerp(vel, clamp((sy - prev) / vh / Math.max(dt, 0.004), -6, 6), 1 - Math.exp(-dt * 12));
    time += dt;

    const s = sample(sy);
    dom.frame(sy, vel, dt);

    if (portraitReady && intro < 1) intro = Math.min(1, intro + dt / 2.2);
    if (intro < 1 && s.a === L.portrait && s.m === 0) {
      s.b = L.portrait;
      s.a = L.swarm;
      s.m = intro;
      s.nr *= ease(clamp(intro * 1.2 - 0.2));
      s.dr *= intro;
    }
    const birth = intro < 1 ? Math.max(0, 1 - Math.abs(intro - 0.2) / 0.2) * 0.55 : 0;
    mind.awake(sy < vh * 5.4 || mind.hurt > 0.01);
    mind.frame(dt, s);

    mouse.x += (mouse.tx - mouse.x) * (1 - Math.exp(-dt * 5));
    mouse.y += (mouse.ty - mouse.y) * (1 - Math.exp(-dt * 5));
    mouse.sx += (mouse.tx - mouse.sx) * (1 - Math.exp(-dt * 12));
    mouse.sy += (mouse.ty - mouse.sy) * (1 - Math.exp(-dt * 12));
    shock.t += dt;
    const shockR = shock.t * 1.7;
    const shockA = shock.a * Math.exp(-shock.t * 2.1);
    flash *= Math.exp(-dt * 2.4);

    // Gates: a critically damped flight towards wherever the pipeline is
    const pull = 5;
    G.v += ((G.want - G.at) * pull - G.v * 2 * Math.sqrt(pull)) * dt;
    G.at += G.v * dt;
    G.open = G.open.map((o, i) => lerp(o, G.done[i] ? 1 : 0, 1 - Math.exp(-dt * 4)));
    G.glow = lerp(G.glow, G.sun, 1 - Math.exp(-dt * 1.5)); // past the last gate, the tunnel opens onto the black hole
    if (G.glow * s.gt > 0.01) {
      const k = G.glow * s.gt;
      s.bh = Math.max(s.bh, ease(clamp(k)));
      s.bd = lerp(26, 8.8, ease(clamp(k)));
      s.bi = 0.17;
      s.br = -0.38;
      s.bx = asp < 1 ? 0 : s.x * 0.4;
      s.by = asp < 1 ? 0.42 : 0;
      s.dim *= 1 - k * 0.72;
    }
    const gv = Math.abs(G.v) * s.gt;
    travel += dt * (0.6 + s.wp * 14) + G.v * dt * 14 * s.gt + vel * dt * 5;
    warp = clamp(s.wp + gv * 0.9 + Math.max(0, Math.abs(vel) - 0.8) * 0.16);

    const vp = viewProj(mouse.x, mouse.y);
    const between = s.gt ? clamp(Math.min(Math.abs(G.at - Math.round(G.at)), 0.3) / 0.3) : 0;
    const ox = s.x * (1 - ease(between));

    gl.disable(gl.BLEND);
    into(skyRT);
    gl.useProgram(bg.p);
    gl.uniform1f(bg.u.uT, time);
    gl.uniform1f(bg.u.uAsp, asp);
    gl.uniform1f(bg.u.uBH, s.bh);
    gl.uniform1f(bg.u.uDist, s.bd);
    gl.uniform1f(bg.u.uInc, s.bi + mouse.y * 0.03);
    gl.uniform1f(bg.u.uRoll, s.br);
    gl.uniform1f(bg.u.uHz, s.hz);
    gl.uniform1f(bg.u.uStars, s.st);
    gl.uniform1f(bg.u.uYaw, sy / vh / 9 + mouse.x * 0.04);
    gl.uniform2f(bg.u.uOff, s.bx + mouse.x * 0.02, s.by + mouse.y * 0.02);
    gl.uniform1i(bg.u.uSteps, small ? 64 : quality < 0.8 ? 72 : 100);
    gl.uniform1f(bg.u.uDr, mind.alive ? s.dr : 0);
    bind(0, mind.sky.out.t);
    gl.uniform1i(bg.u.uDream, 0);
    quad();

    into(sceneRT);
    gl.useProgram(up.p);
    bind(0, skyRT.t);
    gl.uniform1i(up.u.uTex, 0);
    gl.uniform2f(up.u.uPxl, 0.35 / skyRT.w, 0.35 / skyRT.h);
    quad();

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    if (s.nr > 0.01 && mind.alive) {
      const place = (u) => {
        gl.uniformMatrix4fv(u.uVP, false, vp);
        gl.uniform1f(u.uFly, s.fl);
        gl.uniform1f(u.uFz, s.fz);
        gl.uniform1f(u.uT, time);
        gl.uniform3f(u.uC, s.x, s.y + 0.27 * s.s, Math.min(s.s, 2.4) / 1.9);
        gl.uniform1f(u.uEdge, asp < 1 ? -9 : 0.02);
      };
      gl.useProgram(links.p);
      place(links.u);
      bind(0, mind.linkTex.t);
      gl.uniform1i(links.u.uLinks, 0);
      gl.uniform1f(links.u.uTime, time);
      gl.uniform1f(links.u.uAl, s.nr * (0.5 + s.fl * 0.7 + mind.hurt));
      gl.drawArrays(gl.LINES, 0, mind.links * 24);
      gl.useProgram(neurons.p);
      place(neurons.u);
      mind.face.layers.forEach((r, i) => {
        bind(i, r.t);
        gl.uniform1i(neurons.u[`uL${i}`], i);
      });
      gl.uniform1f(neurons.u.uAl, s.nr);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, HID * 3);
    }

    if (warp > 0.02 && s.hz < 0.6) {
      gl.useProgram(streak.p);
      gl.uniformMatrix4fv(streak.u.uVP, false, vp);
      gl.uniform1f(streak.u.uTravel, travel * 1.5);
      gl.uniform1f(streak.u.uLen, 0.3 + warp * 7);
      gl.uniform1f(streak.u.uI, warp * 1.5);
      gl.drawArrays(gl.LINES, 0, small ? 1200 : 3200);
    }

    if (s.dim > 0.01) {
      gl.useProgram(pt.p);
      bind(0, posTex.t, gl.TEXTURE_2D_ARRAY);
      bind(1, colTex.t, gl.TEXTURE_2D_ARRAY);
      gl.uniform1i(pt.u.uPos, 0);
      gl.uniform1i(pt.u.uCol, 1);
      bind(2, mind.face.out.t);
      gl.uniform1i(pt.u.uFace, 2);
      gl.uniform1f(pt.u.uHurt, mind.hurt);
      gl.uniformMatrix4fv(pt.u.uVP, false, vp);
      const sway = Math.sin(time * 0.45) * s.sw;
      gl.uniformMatrix4fv(pt.u.uM, false, model(s.gt ? ox : s.x, s.gt ? 0 : s.y, 0, s.gt ? 1 : s.s, s.rx, s.ry + sway + (s.a === L.portrait || s.b === L.portrait ? mouse.x * 0.13 : 0)));
      gl.uniform1i(pt.u.uA, s.a);
      gl.uniform1i(pt.u.uB, s.b);
      gl.uniform1i(pt.u.uSide, SIDE);
      gl.uniform1f(pt.u.uMix, s.m);
      gl.uniform1f(pt.u.uT, time);
      gl.uniform1f(pt.u.uPx, (H * FOV) / 2 * s.s);
      gl.uniform1f(pt.u.uTravel, travel);
      gl.uniform1f(pt.u.uTurb, 0.8);
      gl.uniform1f(pt.u.uAsp, asp);
      gl.uniform2f(pt.u.uMouse, mouse.sx, mouse.sy);
      gl.uniform1f(pt.u.uMouseF, mouse.f * (s.a === L.portrait ? 0.1 : 1));
      gl.uniform2f(pt.u.uShockO, shock.x, shock.y);
      gl.uniform1f(pt.u.uShock, shockR);
      gl.uniform1f(pt.u.uShockA, shockA);
      gl.uniform1f(pt.u.uDim, s.dim);
      gl.uniform1f(pt.u.uSolid, s.solid);
      gl.drawArrays(gl.POINTS, 0, N);
    }

    if (s.gt > 0.02) {
      gl.useProgram(gate.p);
      gl.uniformMatrix4fv(gate.u.uVP, false, vp);
      gl.uniform1f(gate.u.uT, time);
      for (let g = 2; g >= 0; g--) {
        const z = (G.at - g) * 15;
        if (z > 5.2 || z < -36) continue;
        const near = clamp((5.2 - z) / 2.4) * clamp((z + 36) / 10) * s.gt;
        const o = G.open[g];
        const c = [lerp(1, 0.42, o), lerp(0.7, 0.95, o), lerp(0.12, 0.72, o)];
        gl.uniform1f(gate.u.uOpen, ease(o));
        gl.uniform1f(gate.u.uWait, G.wait === g ? 1 : 0);
        gl.uniform3fv(gate.u.uC, c);
        gl.uniform1f(gate.u.uAl, near);
        const size = (asp < 1 ? s.s : 1) * 1.36;
        const turn = Math.sin(time * 0.4 + g) * 0.16 - (asp < 1 ? 0 : 0.22) * (1 - between);
        [[3, -0.9], [2, -0.45], [0, 0], [1, 0.4]].forEach(([slice, dz]) => {
          gl.uniform1i(gate.u.uSlice, slice);
          const m2 = model(ox + Math.sin(turn) * dz, s.y, z + dz, size, 0, turn);
          gl.uniformMatrix4fv(gate.u.uM, false, m2);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        });
      }
    }

    // Bloom
    gl.disable(gl.BLEND);
    gl.useProgram(down.p);
    gl.uniform1i(down.u.uTex, 0);
    let from = sceneRT;
    mips.forEach((m, i) => {
      into(m);
      bind(0, from.t);
      gl.uniform2f(down.u.uPxl, 1 / from.w, 1 / from.h);
      gl.uniform1f(down.u.uFirst, i ? 0 : 1);
      quad();
      from = m;
    });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(up.p);
    for (let i = mips.length - 1; i > 0; i--) {
      into(mips[i - 1]);
      bind(0, mips[i].t);
      gl.uniform2f(up.u.uPxl, 1 / mips[i].w, 1 / mips[i].h);
      quad();
    }

    gl.disable(gl.BLEND);
    into(null);
    gl.useProgram(post.p);
    bind(0, sceneRT.t);
    bind(1, mips[0].t);
    gl.uniform1i(post.u.uTex, 0);
    gl.uniform1i(post.u.uBloom, 1);
    gl.uniform1f(post.u.uCh, clamp(warp * 0.009 + Math.abs(vel) * 0.002 + shockA * 0.006, 0.0012, 0.022));
    gl.uniform1f(post.u.uWhite, s.wh);
    gl.uniform1f(post.u.uFlash, Math.max(flash, birth));
    gl.uniform1f(post.u.uT, time);
    gl.uniform1f(post.u.uAsp, asp);
    gl.uniform1f(post.u.uShock, shockR);
    gl.uniform1f(post.u.uShockA, shockA);
    gl.uniform2f(post.u.uShockO, shock.x, shock.y);
    gl.uniform2f(post.u.uCen, intro < 1 ? (s.x * FOV) / CAM / asp : s.gt * between < 1 && s.gt ? ox * 0.23 : 0, 0);
    quad();

    // Screens go on after the bloom, so the products stay sharp
    if (s.sc > 0.01) {
      loadScreens();
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(screen.p);
      gl.uniformMatrix4fv(screen.u.uVP, false, vp);
      gl.uniform1i(screen.u.uTex, 0);
      bind(1, mind.sky.out.t);
      gl.uniform1i(screen.u.uDream, 1);
      gl.uniform2f(screen.u.uMouse, mouse.x, mouse.y);
      gl.uniform1f(screen.u.uShift, clamp(vel * 0.004, -0.012, 0.012));
      gl.uniform1f(screen.u.uBend, clamp(vel * 0.22, -0.6, 0.6));
      gl.uniform1f(screen.u.uCurve, 0.085);
      const c = sy + vh / 2;
      const tall = asp < 1;
      let p = 0;
      if (c <= screenY[0]) p = (c - screenY[0]) / vh;
      else {
        p = screenY.length - 1;
        for (let i = 0; i < screenY.length - 1; i++) if (c < screenY[i + 1]) {
          p = i + (c - screenY[i]) / (screenY[i + 1] - screenY[i]);
          break;
        }
        if (c > screenY[screenY.length - 1]) p += (c - screenY[screenY.length - 1]) / vh;
      }
      // Each screen rests for a moment in front of the reader
      const f = p - Math.round(p);
      p = Math.round(p) + Math.sign(f) * (Math.abs(f) * 2) ** 2.2 / 2;
      screenTex
        .map((x, i) => ({ x, d: i - p }))
        .filter((o) => o.x.ready && Math.abs(o.d) < 2.4)
        .sort((a, b) => Math.abs(b.d) - Math.abs(a.d))
        .forEach(({ x, d }) => {
          const a = d * 0.95;
          const rad = tall ? 2.2 : 3.4;
          const fade = (tall ? clamp(1.3 - Math.abs(d) * 2) : clamp((2.4 - Math.abs(d)) / 1.2)) * s.sc;
          bind(0, x.t);
          gl.uniform1f(screen.u.uAl, fade);
          gl.uniform1f(screen.u.uOn, clamp(1 - Math.abs(d) * 1.3));
          const cx = tall ? 0 : -1.5 * clamp(asp / 1.6, 0.75, 1.15);
          const size = tall ? Math.min(0.74, asp * 1.34) : clamp(asp * 0.8, 0.8, 1.4);
          gl.uniformMatrix4fv(screen.u.uM, false, model(cx - Math.abs(Math.sin(a)) * (tall ? 0.5 : 1.7), (tall ? 1.15 : 0.05) - d * (tall ? 1.5 : 1.35), (Math.cos(a) - 1) * rad, size, 0.02 - mouse.y * 0.05, (tall ? 0 : 0.2) + a * 0.85 + mouse.x * 0.08, -0.02 + d * 0.06));
          gl.drawArrays(gl.TRIANGLES, 0, 28 * 14 * 6);
        });
    }
  }

  /* ================================================================ Loop */
  let slow = 0;
  let seen = 0;
  let frameId = 0;
  let lost = false;
  function loop(t) {
    frameId = requestAnimationFrame(loop);
    const raw = (t - last) / 1000;
    last = t;
    draw(clamp(raw, 0.001, 0.05));
    // Step the resolution down if this machine can't keep up
    if (raw < 0.25 && ++seen > 50) {
      slow += raw > 0.0235 ? 1 : -0.6;
      slow = Math.max(0, slow);
      if (slow > 45 && quality > 0.5) {
        quality -= 0.17;
        slow = 0;
        seen = 0;
        resize();
      }
    }
  }
  const start = () => {
    cancelAnimationFrame(frameId);
    last = performance.now();
    seen = 0;
    frameId = requestAnimationFrame(loop);
  };
  document.addEventListener("visibilitychange", () => (document.hidden || lost ? cancelAnimationFrame(frameId) : start()));
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    cancelAnimationFrame(frameId);
    root.classList.remove("fx", "fx-ready");
    canvas.remove();
    $$(".hero__copy, .waiting, .problem a, .product__body").forEach((el) => el.removeAttribute("style"));
    $$(".beats, .mind, .grown").forEach((el) => el.remove());
    mind.awake(false);
    lost = true;
    dispatchEvent(new Event("fx-lost"));
  });

  let rt;
  let lastW = innerWidth;
  addEventListener("resize", () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      resize();
      if (lastW !== innerWidth) makeName();
      lastW = innerWidth;
    }, 120);
  });
  new ResizeObserver(() => vw && measure()).observe(document.body);

  // On a tall screen the gate sits above the console, so the hero button lands with both in view
  $("[data-approve-first]")?.addEventListener("click", (e) => {
    if (asp >= 1) return;
    e.preventDefault();
    scrollTo({ top: pageTop($(".sdlc")) - vh * 0.5, behavior: "smooth" });
  });

  resize();
  const born = () => {
    portraitReady = true;
    root.classList.add("fx-ready");
  };
  loadImage("assets/portrait-front.webp").then((im) => {
    // The lesson: a small copy of the photo goes to the worker, and nowhere else
    const w = 323;
    const h = 351;
    const data = pixels(w, h, (x) => x.drawImage(im, 0, 0, w, h));
    makePortrait(646, 702);
    mind.birth({ w, h, data });
    born();
  }).catch((e) => {
    console.warn("[cosmos] portrait unavailable:", e);
    writeLayer(L.portrait, SHAPES[L.gates]);
    born();
  });
  makeName();
  document.fonts.load("800 100px Archivo", "VINCE").then(makeName, () => {});
  start();
  // For the console: __cosmos.at shows the values the flight is using right now
  window.__cosmos = { G, mind, boom, mouse, get quality() { return quality; }, get at() { return sample(sy); } };
})();
