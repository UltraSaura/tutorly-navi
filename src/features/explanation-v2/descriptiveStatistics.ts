/** Descriptive statistics for bounded integer datasets. No curriculum selection or grading side effects. */
export type FrequencyRow = { value: number; count: number };
export type QuartileConvention = 'nearest-rank' | 'linear-interpolation';
export type ExactStatistic = { numerator: bigint; denominator: bigint };
const abs = (n: bigint) => n < 0n ? -n : n;
function gcd(a: bigint,b: bigint): bigint { a=abs(a);b=abs(b);while(b){[a,b]=[b,a%b];}return a||1n; }
function ratio(n:bigint,d:bigint):ExactStatistic {
  if(d<=0n)throw new Error('invalid_denominator');
  const g=gcd(n,d);return {numerator:n/g,denominator:d/g};
}
export function statisticText(value:ExactStatistic):string {
  return value.denominator===1n?String(value.numerator):value.numerator+'/'+value.denominator;
}
export function statisticAnswerMatches(value:ExactStatistic, raw:string):boolean {
  const clean=raw.trim().replace(/−/g,'-').replace(',','.');
  if(clean.length>40)return false;
  const fraction=/^([+-]?\d+)\s*\/\s*(\d+)$/.exec(clean);
  if(fraction){const d=BigInt(fraction[2]);return d!==0n&&BigInt(fraction[1])*value.denominator===value.numerator*d;}
  const decimal=/^([+-]?)(\d+)(?:\.(\d+))?$/.exec(clean);
  if(!decimal)return false;
  const digits=decimal[3]??'',d=10n**BigInt(digits.length);
  const n=BigInt(decimal[2]+digits)*(decimal[1]==='-'?-1n:1n);
  return n*value.denominator===value.numerator*d;
}
export function describeStatistics(rows:readonly FrequencyRow[], convention:QuartileConvention){
  if(!['nearest-rank','linear-interpolation'].includes(convention))throw new Error('quartile_convention_required');
  if(rows.length<1||rows.length>100)throw new Error('invalid_dataset');
  const counts=new Map<number,number>();let count=0;
  for(const row of rows){
    if(!Number.isSafeInteger(row.value)||Math.abs(row.value)>10000||!Number.isSafeInteger(row.count)||row.count<1||row.count>10000)throw new Error('invalid_frequency_row');
    count+=row.count;if(count>10000)throw new Error('dataset_too_large');
    counts.set(row.value,(counts.get(row.value)??0)+row.count);
  }
  const sorted=[...counts].sort((a,b)=>a[0]-b[0]).map(([value,count])=>({value,count}));
  const at=(index:number)=>{let position=index;for(const row of sorted){if(position<row.count)return row.value;position-=row.count;}throw new Error('rank_out_of_range');};
  const n=BigInt(count);
  const sum=sorted.reduce((total,row)=>total+BigInt(row.value)*BigInt(row.count),0n);
  const squares=sorted.reduce((total,row)=>total+BigInt(row.value)**2n*BigInt(row.count),0n);
  const quartile=(p:1|3):ExactStatistic=>{
    if(convention==='nearest-rank')return ratio(BigInt(at(Math.ceil(p*count/4)-1)),1n);
    const rank=p*(count-1),index=Math.floor(rank/4),remainder=rank%4;
    return ratio(BigInt(at(index))*BigInt(4-remainder)+BigInt(at(Math.min(index+1,count-1)))*BigInt(remainder),4n);
  };
  const variance=ratio(n*squares-sum*sum,n*n);
  return {
    count,sum,minimum:at(0),maximum:at(count-1),range:at(count-1)-at(0),
    mean:ratio(sum,n),median:ratio(BigInt(at(Math.floor((count-1)/2)))+BigInt(at(Math.floor(count/2))),2n),
    q1:quartile(1),q3:quartile(3),quartileConvention:convention,
    variance,standardDeviation:Math.sqrt(Number(variance.numerator)/Number(variance.denominator)),
    frequencies:sorted.map(row=>({...row,frequency:ratio(BigInt(row.count),n)}))
  };
}
