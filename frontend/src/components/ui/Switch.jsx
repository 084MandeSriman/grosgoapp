export default function Switch({on,onChange,label}){
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className={`switch ${on?"on":""}`} onClick={()=>onChange(!on)}><span/></button>;
}
