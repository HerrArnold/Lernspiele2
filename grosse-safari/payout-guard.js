function gsPayoutGuard(s,next,stable){
 if(s.round===next.round&&s.miniPaid&&s.phase==='minigame'){
  if(!next.miniPaid||next.teams.some((t,i)=>t.coins!==s.teams[i].coins))throw Error('Minispiel bereits abgerechnet.');
 }
 if(next.phase==='minigame'&&next.miniPaid&&!s.miniPaid&&!stable)throw Error('Auszahlung benötigt bestätigten Speicherpunkt.');
}