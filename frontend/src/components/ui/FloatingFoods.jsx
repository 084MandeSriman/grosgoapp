export default function FloatingFoods({items=["🥕","🍅","🌶️","🥭","🍋","🥬"]}){
  const spots=[["60%","10%",34,7,0],["84%","18%",42,8,.6],["70%","50%",30,6.5,1.1],["91%","58%",36,9,.3],["57%","74%",32,7.5,1.6],["80%","80%",28,6,.9]];
  return <div className="floaters" aria-hidden>{spots.map(([x,y,s,t,d],i)=><i key={i} style={{"--x":x,"--y":y,"--s":`${s}px`,"--t":`${t}s`,"--d":`${d}s`}}>{items[i%items.length]}</i>)}</div>;
}
