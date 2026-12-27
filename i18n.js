// Languages: the game is written in English; in Portuguese every text shown (page and canvas) is translated on its way to the screen.
// New on-screen text needs an entry in PT (exact) or RULES (with numbers/names in it). Untranslated text just shows in English.
(function(){
"use strict";
const PT={
// menus
"RESUME":"CONTINUAR","LEAVE":"SAIR","SINGLEPLAYER":"UM JOGADOR","MULTIPLAYER":"MULTIJOGADOR","TECH TREE":"PROGRESSO","SETTINGS":"AJUSTES","CREDITS":"CRÉDITOS","BACK":"VOLTAR","DONE":"PRONTO","CLOSE":"FECHAR","MENU":"MENU","Menu":"Menu",
"VISUAL":"VISUAL","AUDIO":"ÁUDIO","LANGUAGES":"IDIOMAS","Radar sweep":"Varredura do radar","Ship motion":"Balanço do navio","Time of day":"Hora do dia","REAL TIME":"HORA REAL","SET TIME":"DEFINIR","HH:MM":"HH:MM",
"Missile detection":"Detecção de mísseis","Ambient":"Ambiente","Engine":"Motor","Firing":"Disparos","Alarms":"Alarmes","On":"Sim","Off":"Não","ON":"LIGADO","OFF":"DESLIGADO",
// single player and rooms
"Your team (you + AI)":"Sua equipe (você + IA)","Enemy team (AI)":"Equipe inimiga (IA)","Neutral traffic":"Tráfego neutro","NEUTRAL SHIP DESTROYED":"NAVIO NEUTRO DESTRUÍDO","NEUTRAL RIG DESTROYED":"PLATAFORMA NEUTRA DESTRUÍDA","Invalid target":"Alvo inválido","Map":"Mapa","Aegean: eastern Cyclades":"Egeu: Cíclades","Aegean":"Egeu","Ship":"Navio","SHIP":"NAVIO","Mission":"Missão","Match time":"Duração","Loadout":"Armamento","LOADOUT":"ARMAMENTO","EDIT":"EDITAR","START":"INICIAR",
"Annihilation":"Aniquilação","Key target: defend":"Alvo chave: defensor","Key target: attack":"Alvo chave: atacante","SELECT SHIP":"ESCOLHER NAVIO","SELECT MAP":"ESCOLHER MAPA",
"Your name":"Seu nome","ROOMS":"SALAS","JOIN":"ENTRAR","CREATE ROOM":"CRIAR SALA","REFRESH":"ATUALIZAR","Room name":"Nome da sala","Password (if any)":"Senha (se houver)","Password (optional)":"Senha (opcional)","Password":"Senha","Mode":"Modo","Players":"Jogadores","Type":"Tipo","Visibility":"Visibilidade","CREATE":"CRIAR","PING":"PING","LEAVE ROOM":"SAIR DA SALA",
"CREW (4 per ship)":"TRIPULAÇÃO (4 por navio)","SOLO SHIP (1 per ship)":"NAVIO SOLO (1 por navio)","Crew (up to 4 per ship)":"Tripulação (até 4 por navio)","Solo ship (1 per ship)":"Navio solo (1 por navio)","Crew":"Tripulação","Solo ship":"Navio solo","PUBLIC LIST":"LISTA PÚBLICA","HIDDEN (name only)":"OCULTA (só pelo nome)",
"Loading...":"Carregando...","No public rooms. Create one!":"Nenhuma sala pública. Crie uma!","Match in progress: you will spectate and play next round.":"Partida em andamento: você assiste e joga a próxima rodada.","Waiting to start.":"Aguardando o início.","ROOM FULL":"SALA CHEIA",
"SPECTATORS":"ESPECTADORES","Nobody waiting":"Ninguém esperando","Empty slots are filled by AI ships":"Vagas livres viram navios da IA","- free -":"- livre -","slot free":"vaga livre","tap":"toque","No crew: this ship is AI-controlled":"Sem tripulação: navio controlado pela IA","MAKE CAPTAIN":"TORNAR CAPITÃO","READY":"PRONTO","NOT READY":"NÃO PRONTO","READY ✓":"PRONTO ✓","CANCEL START":"CANCELAR INÍCIO","random":"aleatório","ANNIHILATION":"ANIQUILAÇÃO","KEY TARGET":"ALVO CHAVE","LOAD":"ARMAS","- SHIP":"- NAVIO","+ SHIP":"+ NAVIO","(host)":"(anfitrião)",
"Joining...":"Entrando...","Creating room...":"Criando sala...","Enter the room name.":"Digite o nome da sala.","Enter a room name.":"Digite um nome para a sala.","Left the room.":"Você saiu da sala.","by the host.":"pelo anfitrião.","the host changed the setup.":"o anfitrião mudou a configuração.",
"TEAM A":"EQUIPE A","TEAM B":"EQUIPE B","a player":"um jogador",
// header and bridge
"BRIDGE":"PONTE","Bridge":"Ponte","Sensors":"Sensores","Weapons":"Armas","Defense":"Defesa","Damage Control":"Controle de Avarias","Aircraft":"Aeronaves","AIRCRAFT":"AERONAVES","DAMAGE CONTROL":"CONTROLE DE AVARIAS","DC Teams:":"Equipes CA:","Condition:":"Condição:","REPAIR":"REPARAR","REPAIRING":"REPARANDO","DEGRADED":"DEGRADADO","Captain only.":"Só o capitão.","CLOSE":"FECHAR","OUT OF ACTION":"FORA DE AÇÃO","Already at 100%.":"Já está em 100%.","No DC team free.":"Nenhuma equipe de CA livre.","Team already working there.":"Equipe já trabalhando aqui.","Ship sunk.":"Navio afundado.","Tap a section.":"Toque numa seção.","Bridge out of action.":"Ponte fora de ação.","DC":"CA","SENSORS":"SENSORES","WEAPONS":"ARMAS","DEFENSE":"DEFESA","BRG":"MARC","SENS":"SENS","WPN":"ARMAS","DEF":"DEF","POS":"POS","UTC":"UTC","CRS":"PROA","SPD":"VEL","KT":"NÓS","kt":"nós",
"TRACKS:":"CONTATOS:","TRK":"CTT","TAG":"TIPO","RNG":"DIST","CONTACT":"CONTATO","No contact selected":"Nenhum contato selecionado","UNKNOWN":"DESCONHECIDO","NEUT":"NEUT","ALLY":"ALIADO","HOSTILE":"HOSTIL","NEUTRAL":"NEUTRO","UNK":"DESC","HOST":"HOSTIL","LOST":"PERDIDO","IDENTIFIED":"IDENTIFICADO","MANUAL":"MANUAL",
"BRIDGE DESTROYED":"PONTE DESTRUÍDA","SPEED":"VELOCIDADE","HELICOPTER":"HELICÓPTERO","BACK TO SHIP":"VOLTAR AO NAVIO","HOVER":"PAIRAR","MAX":"MÁX","IN HANGAR":"NO HANGAR","ALT":"ALT","Deck occupied.":"Convés ocupado.","No helicopter in the air.":"Nenhum helicóptero no ar.","REVERSE":"RÉ","STOP":"PARAR","REV":"RÉ","CRUISE":"1/2","FLANK":"MÁX","HEADING":"PROA","HDG":"PROA","NORTH UP":"NORTE ACIMA","HEADING UP":"PROA ACIMA","DISPLAY":"TELA","Range":"Alcance","Rings":"Anéis","Labels":"Nomes","Grid":"Grade",
"VIEW":"VISÃO","ACTIVE":"ATIVO","PASSIVE":"PASSIVO","DELETE TRACK":"APAGAR ALVO","Stationary return: cannot identify":"Eco parado: impossível identificar","THERMAL":"TÉRMICO","SONAR":"SONAR","Nothing heard.":"Nada captado.","Active sonar is off.":"Sonar ativo desligado.","Torpedo":"Torpedo","Interrupted: contact lost":"Interrompido: contato perdido","ESM OFF":"ESM DESLIGADO","IDENTIFY":"IDENTIFICAR","CANCEL":"CANCELAR","ESM CONTACTS":"CONTATOS ESM","No emitters heard.":"Nenhum emissor captado.","No contacts yet.":"Sem contatos ainda.","No contacts.":"Sem contatos.","Interrupted: track lost":"Interrompido: contato perdido","Radar silent (EMCON)":"Radar em silêncio (EMCON)","Track lost":"Contato perdido","No vessel":"Nenhuma embarcação","NO VESSEL":"SEM NAVIO","OUT OF RANGE":"FORA DE ALCANCE",
"TARGET":"ALVO","WEAPON":"ARMA","FIRE":"DISPARAR","IN FLIGHT":"EM VOO","None in flight.":"Nenhum em voo.","AIM":"MIRA","TORP":"TORP",
"INCOMING MISSILES":"MÍSSEIS SE APROXIMANDO","No incoming missiles.":"Nenhum míssil se aproximando.","No missile selected":"Nenhum míssil selecionado","TARGETING YOU":"CONTRA VOCÊ","TARGETING ALLY":"CONTRA ALIADO","YOU":"VOCÊ","LAUNCH SAM":"LANÇAR SAM","LR SAM":"SAM LA","Long-range SAM":"SAM de longo alcance","TARGET SELECTED":"ALVEJAR SELECIONADO","AUTO":"AUTO","idle":"parado","JAMMING ON":"INTERFERÊNCIA ATIVA","JAMMING OFF":"INTERFERÊNCIA INATIVA","JAMMING OFF (EMCON)":"INTERFERÊNCIA INATIVA (EMCON)","CHAFF / NOISEMAKERS":"CHAFF / GERADOR DE RUÍDO","DEPLOY CHAFF":"LANÇAR CHAFF","DEPLOY NOISEMAKER":"LANÇAR GERADOR DE RUÍDO","X DESTROYED":"X DESTRUÍDO","DIVERTED":"DESVIADO","JAMMED":"BLOQUEADO","CIWS SET":"CIWS MARCADO",
"DESTROYED":"DESTRUÍDO","SENSORS DESTROYED":"SENSORES DESTRUÍDOS","SHIP DESTROYED":"NAVIO DESTRUÍDO","WEAPONS DESTROYED":"ARMAS DESTRUÍDAS","DEFENSE DESTROYED":"DEFESA DESTRUÍDA","WRECK":"DESTROÇOS",
// match end and goals
"DRAW":"EMPATE","VICTORY":"VITÓRIA","DEFEAT":"DERROTA","RESTART":"REINICIAR","NEXT ROUND":"PRÓXIMA RODADA","VIEW MAP":"VER MAPA","Waiting for the host to start the next round...":"Aguardando o anfitrião iniciar a próxima rodada...","YOU ARE THE KEY TARGET":"VOCÊ É O ALVO CHAVE","Key target sunk.":"Alvo chave afundado.","Key target sunk, attackers wiped out.":"Alvo chave afundado, atacantes eliminados.","Attackers wiped out.":"Atacantes eliminados.","Key target survived.":"O alvo chave sobreviveu.",
// replies from the sim and the room
"Weapons station destroyed.":"Estação de armas destruída.","Defense station destroyed.":"Estação de defesa destruída.","Sensors destroyed.":"Sensores destruídos.","Select a weapon.":"Selecione uma arma.","Select a tracked contact.":"Selecione um contato rastreado.","Target not tracked.":"Alvo não rastreado.","Target destroyed.":"Alvo destruído.","No ammo.":"Sem munição.","Launch aborted.":"Lançamento abortado.","EMCON active: jamming unavailable.":"EMCON ativo: interferência indisponível.","EMCON active: LINK unavailable.":"EMCON ativo: LINK indisponível.","Radar off: LINK unavailable.":"Radar desligado: LINK indisponível.","No chaff left.":"Sem chaff.","No noisemakers left.":"Sem geradores de ruído.","Chaff deployed: no effect.":"Chaff lançado: sem efeito.","Noisemaker deployed: no effect.":"Gerador de ruído lançado: sem efeito.","Invalid target":"Alvo inválido","Select a live incoming missile.":"Selecione um míssil se aproximando.","A SAM cannot engage a torpedo.":"Um SAM não intercepta torpedo.","Bad station.":"Estação inválida.","Unknown command.":"Comando desconhecido.","Bad heading.":"Rumo inválido.","Bad speed.":"Velocidade inválida.","Select a contact.":"Selecione um contato.","Bad aim point.":"Ponto de mira inválido.","Refused.":"Recusado.","No unit.":"Sem unidade.",
"No such player.":"Jogador não existe.","Bad team.":"Equipe inválida.","Crew mode: assign players to ships.":"Modo tripulação: coloque os jogadores em navios.","Team is full.":"Equipe cheia.","Host only.":"Só o anfitrião.","Captain only.":"Só o capitão.","Not available.":"Indisponível.","Only your own ship.":"Só o seu navio.","No such ship.":"Navio não existe.","Ship is full.":"Navio cheio.","Not on that ship.":"Você não está nesse navio.","Unknown ship.":"Navio desconhecido.","Empty ship.":"Navio vazio.","Put at least one player on a team.":"Coloque pelo menos um jogador em uma equipe.",
"Cannot reach the room.":"Não foi possível acessar a sala.","Room closed.":"Sala fechada.","Host left.":"O anfitrião saiu.","Kicked.":"Removido da sala.",
// tech tree
"OWNED":"POSSUÍDO","LOCKED":"BLOQUEADO","Destroyer":"Contratorpedeiro","Cruiser":"Cruzador","Top speed":"Velocidade máxima","Radar":"Radar","Radar signature":"Assinatura radar","Low":"Baixa","Medium":"Média","High":"Alta","ECM":"ECM","Missiles carried":"Mísseis a bordo","Torpedo tubes":"Tubos de torpedo","Thermal":"Térmico","Already unlocked.":"Já possuído.","Unlock the previous hull first.":"Desbloqueie o navio anterior primeiro.","Unknown hull.":"Navio desconhecido.",
"Large anti-submarine destroyer with a quiet gas-turbine hull. Later ships gained a vertical launcher for long-range strike.":"Grande contratorpedeiro antissubmarino, com casco silencioso e turbinas a gás. Os últimos ganharam lançador vertical para ataque de longo alcance.",
"Aegis destroyer built around a phased-array radar, the backbone of the US surface fleet.":"Contratorpedeiro Aegis construído em torno de um radar de varredura eletrônica, a espinha dorsal da frota de superfície dos EUA.",
"The first Aegis cruiser: a Spruance hull carrying a phased-array radar, made to command a group's air defense.":"O primeiro cruzador Aegis: casco do Spruance com radar de varredura eletrônica, feito para comandar a defesa aérea de um grupo.",
"Soviet surface-strike destroyer with supersonic anti-ship missiles, meant to work alongside the Udaloy.":"Contratorpedeiro soviético de ataque de superfície, com mísseis antinavio supersônicos, pensado para atuar junto do Udaloy.",
"A single improved Udaloy (Admiral Chabanenko), adding anti-ship missiles to the anti-submarine design.":"Um único Udaloy aprimorado (Admiral Chabanenko), que soma mísseis antinavio ao projeto antissubmarino.",
"Soviet missile cruiser with large angled launch tubes, built to strike carrier groups.":"Cruzador de mísseis soviético com grandes tubos inclinados, feito para atacar grupos de porta-aviões.",
"China's first destroyer with fixed phased-array radar and vertically launched long-range air defense.":"O primeiro contratorpedeiro chinês com radar de varredura eletrônica fixo e defesa aérea de longo alcance em lançamento vertical.",
"Refined 052C with a flat-panel radar and universal launch cells, built in large numbers.":"052C refinado, com radar de painel plano e células de lançamento universais, construído em grande número.",
"Very large destroyer, often rated a cruiser, with an integrated mast and 112 launch cells.":"Contratorpedeiro muito grande, muitas vezes classificado como cruzador, com mastro integrado e 112 células de lançamento."};
// text with changing parts; captured pieces are translated again
const RULES=[
[/^(BRIDGE|SENSORS|WEAPONS|DEFENSE): (.*)$/,(a,b)=>t(a)+": "+(b==="random"?"aleatório":b)],
[/^Decoy slots (\d+) \/ (\d+)$/,(a,b)=>"Espaços de despistadores "+a+" / "+b],
[/^Active sonar  (ON|OFF)$/,b=>"Sonar Ativo  "+(b==="ON"?"Lig.":"Desl.")],
[/^TRK (\d+)$/,n=>"CTT "+n],
[/^(FLANK|CRUISE) (\d+)$/,(a,n)=>(a==="FLANK"?"MÁXIMA ":"1/2  ")+n],
[/^(LINK)  (ON|OFF)$/,(a,b)=>t(a)+"  "+t(b)],
[/^(.+)  (ON|OFF)$/,(a,b)=>t(a)+"  "+(b==="ON"?"ATIVO":"INATIVO")], // radar and ECM
[/^On · (.+)$/,a=>"Sim · "+a],
[/^TRACKS: (.*)$/,a=>"CONTATOS: "+a],
[/^(\d+) min$/,n=>n+" min"],
[/^(.+) kt$/,a=>a+" nós"],
[/^heard (\d+)s ago$/,n=>"captado há "+n+" s"],
[/^(.+) hears (\d+)$/,(a,b)=>a+" capta "+b],
[/^Identified: (.+)$/,a=>"Identificado: "+t(a)],
[/^Identifying\.\.\. (.+)$/,a=>"Identificando... "+a],
[/^ABORT  (\d+)$/,n=>"ABORTAR  "+n],
[/^RELOADING (\d+)$/,n=>"RECARREGANDO "+n],
[/^SPD (\S+) KT  (.+)$/,(a,b)=>"VEL "+a+" NÓS  "+t(b)],
[/^LAUNCH (.+)$/,a=>"LANÇAR "+a],
[/^(\d+) in flight$/,n=>n+" em voo"],
[/^Chaff (\d+)$/,n=>"Chaff "+n],
[/^Noisemakers (\d+)$/,n=>"Geradores de ruído "+n],
[/^missiles$/,()=>"mísseis"],
[/^torpedoes$/,()=>"torpedos"],
[/^range (.+)$/,a=>"alcance "+a],
[/^MANUAL (.+)$/,a=>"MANUAL "+a],
[/^ENGAGING (.+)$/,a=>"ENGAJANDO "+a],
[/^(.*BRG .*?  )RNG (.*?)  (.+)$/,(a,b,c)=>a.replace("BRG","MARC")+"DIST "+b+"  "+t(c)],
[/^(.+?)  (TARGETING YOU|TARGETING ALLY)  RNG (.+)$/,(a,b,c)=>a+"  "+t(b)+"  DIST "+c],
[/^(.+) (WRECK)$/,(a,b)=>a+" "+t(b)],
[/^WATCHING (.+)$/,a=>"ASSISTINDO "+a],
[/^SUNK$/,()=>"AFUNDADO"],
[/^KEY TARGET: (.+)$/,a=>"ALVO CHAVE: "+a],
[/^(TEAM [AB]) DEFENDS (.*)$/,(a,b)=>t(a)+" DEFENDE "+b],
[/^DEFEND (.*)$/,a=>"DEFENDA "+a],
[/^SINK THE ENEMY KEY TARGET (.*)$/,a=>"AFUNDE O ALVO INIMIGO "+a],
[/^(TEAM [AB]) WINS$/,a=>t(a)+" VENCE"],
[/^(TEAM [AB]): (.+)$/,(a,b)=>t(a)+": "+t(b)],
[/^ships lost (.+)$/,a=>"navios perdidos "+a],
[/^Your team: (.+)$/,a=>"Sua equipe: "+t(a)],
[/^Your team \((TEAM [AB])\): (.+)$/,(a,b)=>"Sua equipe ("+t(a)+"): "+t(b)],
[/^Enemy: (.+)$/,a=>"Inimigo: "+t(a)],
[/^\+(\d+) (\w\w) points \((\d+) sunk, (\d+) identified, (\d+) intercepted(?:, (\d+) neutral sunk)?(, win)?\)$/,(p,n,k,i,c,z,w)=>"+"+p+" pontos "+n+" ("+k+" afundados, "+i+" identificados, "+c+" interceptados"+(z?", "+z+" neutros afundados":"")+(w?", vitória":"")+")"],
[/^No (\w\w) points this time \((\d+) sunk, (\d+) identified, (\d+) intercepted(?:, (\d+) neutral sunk)?(, win)?\)$/,(n,k,i,c,z,w)=>"Sem pontos "+n+" desta vez ("+k+" afundados, "+i+" identificados, "+c+" interceptados"+(z?", "+z+" neutros afundados":"")+(w?", vitória":"")+")"],
[/^total (\d+)$/,n=>"total "+n],
[/^Connected: (.+)$/,a=>"Conectado: "+a],
[/^In room (.+)$/,a=>"Na sala "+a],
[/^Connecting to host\.\.\.$/,()=>"Conectando ao anfitrião..."],
[/^Room "(.+)" created\.$/,a=>"Sala \""+a+"\" criada."],
[/^Room (.+)$/,a=>"Sala "+a],
[/^Players connected: (.+)$/,a=>"Jogadores conectados: "+a],
[/^Press BACK, then START to run the game\.$/,()=>"Toque VOLTAR e depois INICIAR para começar."],
[/^(.+) disconnected\.$/,a=>a+" desconectou."],
[/^Disconnected: (.+)$/,a=>"Desconectado: "+t(a)],
[/^Error: (.+)$/,a=>"Erro: "+t(a)],
[/^Start cancelled: (.+)$/,a=>"Início cancelado: "+t(a)],
[/^(Map|Mode|Type): (.*)$/,(a,b)=>({Map:"Mapa",Mode:"Modo",Type:"Tipo"})[a]+": "+t(b)],
[/^SEND (.+) TO SPECTATORS$/,a=>"MOVER "+a+" P/ ESPECTADORES"],
[/^(.+) \(host\)$/,a=>a+" (anfitrião)"],
[/^SHIP (\d+)$/,n=>"NAVIO "+n],
[/^(BRID|SENS|WEAP|DEFE): (.+)$/,(a,b)=>({BRID:"PASS",SENS:"SENS",WEAP:"ARMA",DEFE:"DEFE"})[a]+": "+t(b)],
[/^STARTING IN (\d+)$/,n=>"INICIANDO EM "+n],
[/^FORCE START \((\d+) ships? not ready\)$/,n=>"FORÇAR INÍCIO ("+n+" navio(s) não pronto(s))"],
[/^MISSION: (.+)$/,a=>"MISSÃO: "+t(a)],
[/^DEFENDER: (.+)$/,a=>"DEFENSOR: "+t(a)],
[/^TIME: (.+)$/,a=>"TEMPO: "+a],
[/^GAME SPEED: (.+)$/,a=>"VELOCIDADE: "+a],
[/^KEY TARGET$/,()=>"ALVO CHAVE"],
[/^Team (\w) defends$/,a=>"Equipe "+a+" defende"],
[/^target: (.+)$/,a=>"alvo: "+a],
[/^(\d+)\/(\d+) players$/,(a,b)=>a+"/"+b+" jogadores"],
[/^max (\d+) per team$/,n=>"máx "+n+" por equipe"],
[/^speed (.+)$/,a=>"velocidade "+a],
[/^tap a free slot to place the selected player$/,()=>"toque numa vaga livre para colocar o jogador selecionado"],
[/^tap a player, then a free slot$/,()=>"toque num jogador e depois numa vaga livre"],
[/^Slots (.+)$/,a=>"Espaços "+a],
[/^\((\d+) slots\)$/,n=>"("+n+" espaços)"],
[/^Not enough slots \((.+)\)\.$/,a=>"Espaços insuficientes ("+a+")."],
[/^(\w\w) POINTS  (\d+)$/,(a,n)=>"PONTOS "+a+"  "+n],
[/^commissioned (\d+)$/,n=>"em serviço em "+n],
[/^tier (\w+)$/,n=>"nível "+n],
[/^UNLOCK (.+)$/,a=>"DESBLOQUEAR "+a],
[/^Need (\d+) points \(you have (\d+)\)\.$/,(a,b)=>"Precisa de "+a+" pontos (você tem "+b+")."],
[/^(.+) \(locked\)$/,a=>a+" (bloqueado)"],
[/^Out of range: (.+)$/,a=>"Fora de alcance: "+a],
[/^Launch aborted: (.+)$/,a=>"Lançamento abortado: "+t(a)],
[/^(.+?) HIT: (.+) DESTROYED$/,(a,b)=>a+" ACERTOU: "+b.split(" + ").map(p=>t(p+" DESTROYED")).join(" + ")], // before the generic DESTROYED rule, which would translate only the last word
[/^(.+) (MISSED|DESTROYED)$/,(a,b)=>a+" "+({MISSED:"ERROU",DESTROYED:"DESTRUÍDO"})[b]],
[/^(.+) HIT: (.+)$/,(a,b)=>a+" ACERTOU: "+t(b)],
[/^((?:[A-Z]+ -\d+%(?:, )?)+)$/,s=>s.split(", ").map(p=>{const m=/^([A-Z]+) -(\d+%)$/.exec(p);return t(m[1])+" -"+m[2];}).join(", ")],
[/^(.+) destroyed\.$/,a=>t(a)+": destruído."],
[/^You do not hold (.+)\.$/,a=>"Você não ocupa: "+t(a)+"."],
[/^(.+) jamming ON\.$/,a=>a+" interferindo."],
[/^(.+) OFF\.$/,a=>a+" desligado."],
[/^Chaff reloading: (.+)$/,a=>"Chaff recarregando: "+a],
[/^Noisemaker reloading: (.+)$/,a=>"Gerador de ruído recarregando: "+a],
[/^Chaff deployed: (\d+) missile\(s\) diverted\.$/,n=>"Chaff lançado: "+n+" míssil(eis) desviado(s)."],
[/^Noisemaker deployed: (\d+) torpedo\(s\) diverted\.$/,n=>"Gerador de ruído lançado: "+n+" torpedo(s) desviado(s)."],
[/^Chaff deployed: no missile within (.+)$/,a=>"Chaff lançado: nenhum míssil a menos de "+a],
[/^Noisemaker deployed: no torpedo within (.+)$/,a=>"Gerador de ruído lançado: nenhum torpedo a menos de "+a],
[/^No (.+) ammo\.$/,a=>"Sem munição de "+t(a)+"."],
[/^(.+) reloading: (.+)$/,(a,b)=>t(a)+" recarregando: "+b],
[/^Out of (.+) range: (.+)$/,(a,b)=>"Fora do alcance do "+t(a)+": "+b],
[/^(.+) launched\.$/,a=>t(a)+" lançado."]];
function t(s){ // one piece of text into Portuguese
  const m=/^(\s*)([\s\S]*?)(\s*)$/.exec(String(s)), x=m[2]; let r=PT.hasOwnProperty(x)?PT[x]:null;
  if(r===null&&x.includes("\n")) r=x.split("\n").map(t).join("\n");
  if(r===null&&x.includes(" · ")&&!/^On · /.test(x)) r=x.split(" · ").map(t).join(" · ");
  if(r===null) for(const [re,f] of RULES){ const g=re.exec(x); if(g){ r=f(...g.slice(1)); break; } }
  return m[1]+(r===null?x:r)+m[3]; }
const seen=new Map(); // the radars write the same labels every frame
let lang=null; try{ lang=localStorage.getItem("emcon.lang"); }catch(e){}
if(lang!=="en"&&lang!=="pt") lang=/^pt/i.test(navigator.language||"")?"pt":"en"; // the phone's language until the player picks one
const TX=(window.GameText&&window.GameText.TX)||(x=>x); // placeholders from text.js ({{counter}} ...) are filled in here, before translating
function tr(s){ s=TX(s); if(lang!=="pt") return s; let r=seen.get(s); if(r===undefined){ if(seen.size>2000) seen.clear(); seen.set(s,r=t(s)); } return r; }
const P=CanvasRenderingContext2D.prototype, fill=P.fillText, meas=P.measureText;
P.fillText=function(s,...a){ return fill.call(this,tr(String(s)),...a); };
P.measureText=function(s){ return meas.call(this,tr(String(s))); };
const ATTRS=["placeholder","aria-label","title","alt"];
function text(n){ if(n.__en===undefined||n.nodeValue!==n.__out) n.__en=n.nodeValue; // the game wrote new English here
  const o=tr(n.__en); n.__out=o; if(n.nodeValue!==o) n.nodeValue=o; }
function attr(el,a){ const v=el.getAttribute(a); if(v===null) return; const st=el.__at||(el.__at={}); if(!st[a]||v!==st[a].out) st[a]={en:v}; const o=tr(st[a].en); st[a].out=o; if(v!==o) el.setAttribute(a,o); }
function walk(n){ if(n.nodeType===3){ text(n); return; } if(n.nodeType!==1||n.tagName==="SCRIPT"||n.tagName==="STYLE") return; for(const a of ATTRS) attr(n,a); for(const c of n.childNodes) walk(c); }
new MutationObserver(list=>{ for(const m of list){ if(m.type==="characterData") text(m.target); else if(m.type==="attributes") attr(m.target,m.attributeName); else m.addedNodes.forEach(walk); } })
  .observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:ATTRS});
walk(document.body);
window.I18n={ get lang(){ return lang; }, set(l){ lang=l; try{ localStorage.setItem("emcon.lang",l); }catch(e){} document.documentElement.lang=l; walk(document.body); } };
})();
