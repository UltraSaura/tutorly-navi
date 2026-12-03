export type GeometryPoint = { x: number; y: number };
export type GeometryTaskKind =
  | 'distance' | 'angle' | 'classify-triangle' | 'classify-quadrilateral'
  | 'line-relation' | 'circle-diameter' | 'circle-radius' | 'perimeter' | 'polygon-area' | 'composite-area' | 'circle-circumference' | 'circle-area'
  | 'prism-volume' | 'prism-surface-area' | 'reflect-axis' | 'central-symmetry'
  | 'translate' | 'rotate-quarter-turn' | 'homothety' | 'pythagoras'
  | 'pythagoras-converse' | 'thales' | 'thales-converse' | 'right-triangle-trigonometry' | 'similarity-ratio'
  | 'net-face-count' | 'coordinate-proof' | 'proof-step' | 'construction-check';

export type GeometryTask = {
  kind: GeometryTaskKind;
  points: GeometryPoint[];
  dimensions?: number[];
  axisX?: number;
  vector?: GeometryPoint;
  center?: GeometryPoint;
  scale?: number;
  ratio?: number;
  relation?: 'sin' | 'cos' | 'tan';
  angleVertexIndex?: number;
  claim?: 'collinear'|'parallel'|'perpendicular'|'equal-distance'|'right-triangle';
};

export type GeometryResult = { answer: string; exact: boolean; tolerance: number; explanation: string; invariant: string };
const round = (n: number, places = 3) => Number(n.toFixed(places));
const fmt = (n: number) => String(round(n));
const distance = (a: GeometryPoint, b: GeometryPoint) => Math.hypot(b.x - a.x, b.y - a.y);
const same = (a: number, b: number, e = 1e-9) => Math.abs(a - b) <= e;
const cross = (a: GeometryPoint, b: GeometryPoint, c: GeometryPoint) => (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
const sideLengths = (p: GeometryPoint[]) => p.map((point, i) => distance(point, p[(i+1)%p.length]));
const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : Math.abs(a);
const rational = (n: number, d = 1) => { const divisor = gcd(Math.round(n), Math.round(d)) || 1; return `${Math.round(n)/divisor}${Math.round(d)/divisor === 1 ? '' : `/${Math.round(d)/divisor}`}`; };

/** Deterministic calculations shared by artifact validation, authoring preview and learner evaluation. */
export function calculateGeometry(task: GeometryTask): GeometryResult | null {
  const p = task.points;
  switch (task.kind) {
    case 'distance': {
      if (p.length !== 2) return null;
      const squared = (p[1].x-p[0].x)**2 + (p[1].y-p[0].y)**2;
      if(squared===0)return null;
      const root = Math.sqrt(squared);
      return { answer: Number.isInteger(root) ? String(root) : fmt(root), exact: Number.isInteger(root), tolerance: Number.isInteger(root) ? 0 : 0.005, explanation: `La distance se calcule avec les écarts horizontal et vertical : √(${(p[1].x-p[0].x)**2} + ${(p[1].y-p[0].y)**2}).`, invariant: `distance²=${squared}` };
    }
    case 'angle': {
      if (p.length !== 3 || same(distance(p[0],p[1]),0) || same(distance(p[2],p[1]),0)) return null;
      const u={x:p[0].x-p[1].x,y:p[0].y-p[1].y},v={x:p[2].x-p[1].x,y:p[2].y-p[1].y};
      const deg=Math.acos(Math.max(-1,Math.min(1,(u.x*v.x+u.y*v.y)/(Math.hypot(u.x,u.y)*Math.hypot(v.x,v.y)))))*180/Math.PI;
      return {answer:fmt(deg),exact:Number.isInteger(deg),tolerance:Number.isInteger(deg)?0:0.1,explanation:'L’angle se mesure au sommet, entre les deux demi-droites. La mesure est arrondie au dixième de degré.',invariant:`angle=${round(deg,1)}°`};
    }
    case 'line-relation': {
      if(p.length!==4)return null;
      const u={x:p[1].x-p[0].x,y:p[1].y-p[0].y},v={x:p[3].x-p[2].x,y:p[3].y-p[2].y};
      if(Math.hypot(u.x,u.y)===0||Math.hypot(v.x,v.y)===0)return null;
      const relation=same(u.x*v.y-u.y*v.x,0)?'parallèles':same(u.x*v.x+u.y*v.y,0)?'perpendiculaires':'sécantes non perpendiculaires';
      return {answer:relation,exact:true,tolerance:0,explanation:'On compare les directions des deux droites : un déterminant nul indique des directions parallèles; un produit scalaire nul indique un angle droit.',invariant:`det=${u.x*v.y-u.y*v.x};dot=${u.x*v.x+u.y*v.y}`};
    }
    case 'classify-triangle': {
      if (p.length !== 3 || Math.abs(cross(...p as [GeometryPoint,GeometryPoint,GeometryPoint])) < 1e-9) return null;
      const sides=sideLengths(p), squares=sides.map(x=>round(x*x,8)).sort((a,b)=>a-b);
      const sideClass=sides.every(x=>same(x,sides[0]))?'équilatéral':sides.some((x,i)=>sides.some((y,j)=>j>i&&same(x,y)))?'isocèle':'scalène';
      const right=same(squares[0]+squares[1],squares[2],1e-8);
      return {answer:right?`${sideClass}, rectangle`:sideClass,exact:true,tolerance:0,explanation:right?'Les carrés des deux plus petits côtés ont une somme égale au carré du plus grand côté : le triangle est rectangle.':'On compare les longueurs des côtés pour classer le triangle par ses côtés.',invariant:`sides²=${squares.join(',')};area2=${Math.abs(cross(...p as [GeometryPoint,GeometryPoint,GeometryPoint]))}`};
    }
    case 'classify-quadrilateral': {
      if (p.length !== 4 || Math.abs(p.reduce((a,q,i)=>a+q.x*p[(i+1)%4].y-p[(i+1)%4].x*q.y,0)) < 1e-9) return null;
      const sides=sideLengths(p), vectors=p.map((q,i)=>({x:p[(i+1)%4].x-q.x,y:p[(i+1)%4].y-q.y}));
      const parallel=(a:GeometryPoint,b:GeometryPoint)=>same(a.x*b.y-a.y*b.x,0);
      const allEqual=sides.every(x=>same(x,sides[0])); const oppositeParallel=parallel(vectors[0],vectors[2])&&parallel(vectors[1],vectors[3]);
      const right=Array.from({length:4},(_,i)=>vectors[i].x*vectors[(i+1)%4].x+vectors[i].y*vectors[(i+1)%4].y).every(x=>same(x,0));
      const result=right&&allEqual?'carré':right?'rectangle':allEqual?'losange':oppositeParallel?'parallélogramme':'quadrilatère';
      return {answer:result,exact:true,tolerance:0,explanation:'On vérifie les longueurs des côtés et le parallélisme des côtés opposés avant de nommer la figure.',invariant:`parallel=${oppositeParallel};right=${right};equal=${allEqual}`};
    }
    case 'circle-diameter': case 'circle-radius': {
      const value=task.dimensions?.[0];if(value===undefined||!Number.isFinite(value)||value<=0)return null;
      return {answer:fmt(task.kind==='circle-diameter'?value*2:value/2),exact:true,tolerance:0,explanation:task.kind==='circle-diameter'?'Le diamètre traverse le centre et mesure deux fois le rayon.':'Le rayon est la moitié du diamètre.',invariant:`diameter=${fmt(value*2)}`};
    }
    case 'perimeter': case 'polygon-area': case 'composite-area': {
      if(p.length<3||Math.abs(p.reduce((a,q,i)=>a+q.x*p[(i+1)%p.length].y-p[(i+1)%p.length].x*q.y,0))<1e-9)return null;
      const area2=Math.abs(p.reduce((a,q,i)=>a+q.x*p[(i+1)%p.length].y-p[(i+1)%p.length].x*q.y,0));
      if(task.kind==='polygon-area'||task.kind==='composite-area')return {answer:rational(area2,2),exact:true,tolerance:0,explanation:task.kind==='composite-area'?'On partage la figure composée en formes simples sans chevauchement, puis on additionne leurs aires.':'L’aire du polygone se calcule en décomposant ou avec la somme orientée des produits des coordonnées; ici le résultat est exact.',invariant:`double-area=${area2}`};
      const lengths=sideLengths(p),total=lengths.reduce((a,b)=>a+b,0),exact=lengths.every(x=>Number.isInteger(x));
      return {answer:fmt(total),exact,tolerance:exact?0:0.005,explanation:'Le périmètre est la somme des longueurs de tous les côtés.',invariant:`side-lengths=${lengths.map(fmt).join(',')}`};
    }
    case 'circle-circumference': case 'circle-area': {
      const r=task.dimensions?.[0]; if(r===undefined||!Number.isFinite(r)||r<=0)return null;
      const value=task.kind==='circle-area'?Math.PI*r*r:2*Math.PI*r;
      return {answer:fmt(value),exact:false,tolerance:0.005,explanation:task.kind==='circle-area'?'L’aire d’un disque est π × rayon². Le résultat est arrondi au millième.':'La circonférence est 2 × π × rayon. Le résultat est arrondi au millième.',invariant:`r=${r};pi=${Math.PI}`};
    }
    case 'prism-volume': case 'prism-surface-area': {
      const d=task.dimensions; if(!d||d.length!==3||d.some(x=>!Number.isFinite(x)||x<=0))return null;
      const [a,b,c]=d, value=task.kind==='prism-volume'?a*b*c:2*(a*b+a*c+b*c);
      return {answer:fmt(value),exact:true,tolerance:0,explanation:task.kind==='prism-volume'?'Le volume du pavé droit est aire de base × hauteur, soit longueur × largeur × hauteur.':'La surface totale est la somme des aires des six faces : deux de chaque paire de rectangles.',invariant:`dimensions=${d.join('×')}`};
    }
    case 'reflect-axis': case 'central-symmetry': case 'translate': case 'rotate-quarter-turn': case 'homothety': {
      if(!p.length)return null;
      const transformed=p.map(q=>{
        if(task.kind==='reflect-axis')return{x:2*(task.axisX??0)-q.x,y:q.y};
        if(task.kind==='central-symmetry'){const c=task.center??{x:0,y:0};return{x:2*c.x-q.x,y:2*c.y-q.y};}
        if(task.kind==='translate'){const v=task.vector??{x:0,y:0};return{x:q.x+v.x,y:q.y+v.y};}
        if(task.kind==='rotate-quarter-turn'){const c=task.center??{x:0,y:0},x=q.x-c.x,y=q.y-c.y;return{x:c.x-y,y:c.y+x};}
        const c=task.center??{x:0,y:0},k=task.scale??1;return{x:c.x+k*(q.x-c.x),y:c.y+k*(q.y-c.y)};
      });
      const invariantBefore=sideLengths(p),invariantAfter=sideLengths(transformed);
      if(['reflect-axis','central-symmetry','translate','rotate-quarter-turn'].includes(task.kind)&&invariantBefore.some((v,i)=>!same(v,invariantAfter[i])))return null;
      return {answer:transformed.map(q=>`${fmt(q.x)};${fmt(q.y)}`).join('|'),exact:true,tolerance:0,explanation:'Chaque point est transformé par la règle indiquée; les longueurs sont conservées pour une isométrie et sont multipliées par le rapport pour une homothétie.',invariant:`sides=${invariantAfter.map(fmt).join(',')};points=${transformed.map(q=>`${q.x},${q.y}`).join('|')}`};
    }
    case 'pythagoras': case 'pythagoras-converse': {
      if(p.length!==3)return null; const s=sideLengths(p).map(v=>round(v*v,8)).sort((a,b)=>a-b); if(s[0]===0)return null;
      const valid=same(s[0]+s[1],s[2],1e-8);
      return {answer:task.kind==='pythagoras'?(valid?'oui':'non'):(valid?'rectangle':'non rectangle'),exact:true,tolerance:0,explanation:task.kind==='pythagoras'?'Dans un triangle rectangle, le carré de l’hypoténuse égale la somme des carrés des deux autres côtés.':'La réciproque exige de vérifier que la somme des carrés des deux plus petits côtés égale le carré du plus grand.',invariant:`sorted-side-squares=${s.join(',')};right=${valid}`};
    }
    case 'thales': case 'thales-converse': {
      if(p.length!==5)return null;
      const [o,a,b,m,n]=p, alignedOM=same(cross(o,m,a),0,1e-9),alignedON=same(cross(o,n,b),0,1e-9);
      const ratio1=distance(o,m)/distance(o,a),ratio2=distance(o,n)/distance(o,b);
      const parallelMNAB=same((n.y-m.y)*(b.x-a.x)-(n.x-m.x)*(b.y-a.y),0,1e-8);
      const proportional=alignedOM&&alignedON&&same(ratio1,ratio2,1e-8);
      const valid=task.kind==='thales'?parallelMNAB&&alignedOM&&alignedON:proportional;
      return {answer:task.kind==='thales'?(valid?'oui':'non'):(valid?'parallèles':'non parallèles'),exact:true,tolerance:0,explanation:task.kind==='thales'?'Dans la configuration de Thalès, les parallèles et l’alignement permettent d’établir l’égalité des rapports de longueurs.':'Pour la réciproque, on vérifie d’abord l’alignement puis l’égalité des deux rapports avant de conclure au parallélisme.',invariant:`aligned=${alignedOM&&alignedON};parallel=${parallelMNAB};ratios=${fmt(ratio1)},${fmt(ratio2)}`};
    }
    case 'right-triangle-trigonometry': {
      if(p.length!==3||!task.relation)return null;
      const lengths=sideLengths(p),hyp=Math.max(...lengths),hypIndex=lengths.indexOf(hyp),rightVertex=(hypIndex+2)%3,angleVertex=task.angleVertexIndex;
      const rightDot=(p[(rightVertex+1)%3].x-p[rightVertex].x)*(p[(rightVertex+2)%3].x-p[rightVertex].x)+(p[(rightVertex+1)%3].y-p[rightVertex].y)*(p[(rightVertex+2)%3].y-p[rightVertex].y);
      if(!same(rightDot,0)||angleVertex===undefined||angleVertex===rightVertex||angleVertex<0||angleVertex>2)return null;
      const opp=lengths[(angleVertex+1)%3],adj=lengths[(angleVertex+2)%3];
      const value=task.relation==='sin'?opp/hyp:task.relation==='cos'?adj/hyp:opp/adj;
      return {answer:fmt(value),exact:false,tolerance:0.001,explanation:`Dans un triangle rectangle, ${task.relation} se calcule avec les côtés correspondants; la valeur est arrondie au millième.`,invariant:`ratio=${task.relation}:${fmt(value)}`};
    }
    case 'similarity-ratio': {
      const d=task.dimensions;if(!d||d.length!==2||d[0]<=0||d[1]<=0)return null;
      const ratio=d[1]/d[0];return {answer:fmt(ratio),exact:Number.isInteger(ratio),tolerance:Number.isInteger(ratio)?0:0.001,explanation:'Le rapport de similitude est le quotient de deux longueurs homologues; les angles correspondants restent égaux.',invariant:`scale=${fmt(ratio)}`};
    }
    case 'net-face-count': {
      const count=task.dimensions?.[0];if(count===undefined||!Number.isInteger(count)||count<=0)return null;
      return {answer:String(count),exact:true,tolerance:0,explanation:'Chaque face du patron correspond à une face du solide; on compte les faces une seule fois.',invariant:`faces=${count}`};
    }
    case 'coordinate-proof': case 'proof-step': case 'construction-check': {
      if(!task.claim)return null;
      let verified:boolean;
      if(task.claim==='collinear')verified=p.length>=3&&p.slice(2).every(point=>same(cross(p[0],p[1],point),0,1e-9));
      else if(task.claim==='parallel'||task.claim==='perpendicular'){
        if(p.length<4)return null;const u={x:p[1].x-p[0].x,y:p[1].y-p[0].y},v={x:p[3].x-p[2].x,y:p[3].y-p[2].y};
        if(Math.hypot(u.x,u.y)===0||Math.hypot(v.x,v.y)===0)return null;
        verified=task.claim==='parallel'?same(u.x*v.y-u.y*v.x,0):same(u.x*v.x+u.y*v.y,0);
      }else if(task.claim==='equal-distance')verified=p.length>=4&&same(distance(p[0],p[1]),distance(p[2],p[3]));
      else {if(p.length!==3)return null;const q=sideLengths(p).map(v=>v*v).sort((a,b)=>a-b);verified=same(q[0]+q[1],q[2],1e-8);}
      return {answer:verified?'true':'false',exact:true,tolerance:0,explanation:`La proposition « ${task.claim} » est contrôlée par les coordonnées et les relations exactes; l’apparence de la figure seule ne constitue pas une preuve.`,invariant:`claim=${task.claim};verified=${verified}`};
    }
  }
}

export function geometryAnswerMatches(expected: GeometryResult, answer: string): boolean {
  const value=answer.trim().toLowerCase().replace(',','.').replace(/\s+/g,'');
  if(expected.exact)return value===expected.answer.toLowerCase().replace(/\s+/g,'');
  const parsed=Number(value);
  return Number.isFinite(parsed)&&Math.abs(parsed-Number(expected.answer))<=expected.tolerance;
}
