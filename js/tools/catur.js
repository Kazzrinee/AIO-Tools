
// catur.js — 10 alat catur AIO Tools.
const PIECES = { K:'♔',Q:'♕',R:'♖',B:'♗',N:'♘',P:'♙', k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟' };
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const VALUES = { p:1,n:3,b:3,r:5,q:9,k:0 };
const $ = (el, sel) => el.querySelector(sel);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const field = (label,id,value='') => `<div class="field"><label for="${id}">${label}</label><input id="${id}" value="${esc(value)}"></div>`;
const action = (id,label,cls='btn btn-primary') => `<div class="tool-actions"><button class="${cls}" id="${id}" type="button">${label}</button></div>`;

function validFen(fen) {
  const a=fen.trim().split(/\s+/);
  if(a.length!==6) return false;
  const ranks=a[0].split('/');
  if(ranks.length!==8) return false;
  for(const row of ranks){
    let n=0;
    for(const c of row){
      if(/[1-8]/.test(c)) n+=+c;
      else if(/[prnbqkPRNBQK]/.test(c)) n++;
      else return false;
    }
    if(n!==8) return false;
  }
  return /^[wb]$/.test(a[1]) &&
    /^(K?Q?k?q?|-)$/.test(a[2]) &&
    /^(-|[a-h][36])$/.test(a[3]) &&
    /^\d+$/.test(a[4]) &&
    /^[1-9]\d*$/.test(a[5]) &&
    (a[0].match(/K/g)||[]).length===1 &&
    (a[0].match(/k/g)||[]).length===1;
}

function boardHTML(fen, flip=false) {
  const rows=fen.trim().split(/\s+/)[0].split('/');
  let cells=[];
  rows.forEach(row=>{
    let arr=[];
    for(const c of row){
      if(/[1-8]/.test(c)) arr.push(...Array(+c).fill('.'));
      else arr.push(c);
    }
    cells.push(arr);
  });
  if(flip) cells=cells.slice().reverse().map(r=>r.slice().reverse());
  return `<div class="aio-chess-board" style="display:grid;grid-template-columns:repeat(8,minmax(0,1fr));max-width:440px;border:2px solid var(--border);aspect-ratio:1;margin:12px auto;overflow:hidden">${cells.flatMap((row,r)=>row.map((piece,c)=>`<div style="display:grid;place-items:center;aspect-ratio:1;background:${(r+c)%2?'#b58863':'#f0d9b5'};color:${piece==='.'?'transparent':piece===piece.toUpperCase()?'#fffdf4':'#171717'};font:clamp(20px,6vw,42px)/1 'Segoe UI Symbol',serif;text-shadow:0 1px 2px #555;user-select:none">${PIECES[piece]||''}</div>`)).join('')}</div>`;
}

function show(el,msg){
  const n=el.querySelector('[data-out]');
  if(n)n.textContent=msg;
}

function copy(text){
  if(navigator.clipboard?.writeText)
    navigator.clipboard.writeText(text).catch(()=>{});
}

// 1. CHESS GAME
export async function chessGame(el){
  el.innerHTML=`
    <div class="field"><p id="cg-status">Memuat mesin aturan catur…</p></div>
    <div id="cg-board"></div>
    <div class="tool-actions" style="display:flex;flex-wrap:wrap;gap:8px">
      <button class="btn btn-primary" id="cg-undo">Undo</button>
      <button class="btn" id="cg-redo">Redo</button>
      <button class="btn" id="cg-flip">Balik papan</button>
      <button class="btn" id="cg-reset">Mulai ulang</button>
      <button class="btn" id="cg-pgn">Salin PGN</button>
    </div>
    <div class="field">
      <label>Riwayat langkah</label>
      <div id="cg-history" class="result" style="min-height:48px;white-space:pre-wrap">-</div>
    </div>
    <p class="muted" style="font-size:.85rem">
      Mode lokal dua pemain. Koneksi internet diperlukan untuk memuat chess.js.
      Stockfish/AI belum terpasang.
    </p>`;

  const status=$('#cg-status');
  const board=$('#cg-board');
  const hist=$('#cg-history');

  let Chess;
  try {
    ({Chess}=await import(
      'https://cdn.jsdelivr.net/npm/chess.js@1.4.0/+esm'
    ));
  } catch {
    status.textContent='Library catur gagal dimuat. Periksa koneksi internet.';
    return;
  }

  let game=new Chess();
  let redo=[];
  let flip=false;
  let selected=null;

  const draw=()=>{
    status.textContent=game.isGameOver()
      ? (game.isCheckmate()
        ? 'Skakmat. '+(game.turn()==='w'?'Hitam':'Putih')+' menang.'
        : game.isDraw()?'Remis.':'Permainan selesai.')
      : (game.turn()==='w'?'Giliran Putih':'Giliran Hitam')+
        (game.isCheck()?' — Skak!':'');

    const rows=game.board();
    const order=flip
      ? [...rows].reverse().map(r=>[...r].reverse())
      : rows;

    const last=game.history({verbose:true}).at(-1);
    const targets=selected
      ? game.moves({square:selected,verbose:true}).map(m=>m.to)
      : [];

    board.innerHTML=`
      <div style="
        display:grid;
        grid-template-columns:repeat(8,minmax(0,1fr));
        max-width:440px;
        margin:12px auto;
        border:2px solid var(--border);
        overflow:hidden;
      ">
      ${order.flatMap((row,r)=>row.map((p,c)=>{
        const sq=(flip?7-r:r)*8+(flip?7-c:c);
        const name='abcdefgh'[sq%8]+(8-Math.floor(sq/8));
        const isLast=last&&(last.from===name||last.to===name);
        const isSelected=selected===name;
        const isTarget=targets.includes(name);

        return `
          <button type="button"
            data-sq="${name}"
            aria-label="${name}"
            style="
              position:relative;
              border:0;
              padding:0;
              aspect-ratio:1;
              background:${isSelected?'#eab308':isLast?'#c5c85c':(r+c)%2?'#b58863':'#f0d9b5'};
              font:clamp(20px,6vw,42px)/1 'Segoe UI Symbol',serif;
              color:${p?(p.color==='w'?'#fffdf4':'#171717'):'transparent'};
              text-shadow:0 1px 2px #555;
            ">
            ${p?PIECES[p.color==='w'?p.type.toUpperCase():p.type]:''}
            ${isTarget?`<span style="
              position:absolute;
              width:${p?'85%':'22%'};
              height:${p?'85%':'22%'};
              border:${p?'4px solid #166534':'none'};
              border-radius:50%;
              background:${p?'transparent':'#166534'};
              opacity:.55;
              pointer-events:none;
            "></span>`:''}
          </button>`;
      })).join('')}
      </div>`;

    const history=game.history();
    hist.textContent=history.length
      ? history.reduce((a,m,i)=>
          a+(i%2===0?`${Math.floor(i/2)+1}. `:'')+
          m+(i%2===1?'\n':' '),'')
      : 'Belum ada langkah.';
  };

  board.addEventListener('click',e=>{
    const b=e.target.closest('[data-sq]');
    if(!b||game.isGameOver())return;

    const sq=b.dataset.sq;
    const piece=game.get(sq);

    if(selected){
      const available=game.moves({
        square:selected,
        verbose:true
      });

      const move=available.find(m=>m.to===sq);

      if(move){
        let promotion='q';

        if(move.flags.includes('p')){
          const choice=prompt(
            'Promosi: q = Menteri, r = Benteng, b = Gajah, n = Kuda',
            'q'
          );

          if(choice===null)return;
          promotion=choice.toLowerCase();

          if(!['q','r','b','n'].includes(promotion)){
            status.textContent='Pilihan promosi tidak valid.';
            return;
          }
        }

        try{
          game.move({
            from:selected,
            to:sq,
            promotion
          });
          redo=[];
          selected=null;
          draw();
          return;
        }catch{}
      }
    }

    if(piece&&piece.color===game.turn()){
      selected=sq;
    }else{
      selected=null;
    }
    draw();
  });

  $('#cg-undo').onclick=()=>{
    const m=game.undo();
    if(m)redo.push(m);
    selected=null;
    draw();
  };

  $('#cg-redo').onclick=()=>{
    const m=redo.pop();
    if(m){
      game.move({
        from:m.from,
        to:m.to,
        promotion:m.promotion
      });
      selected=null;
      draw();
    }
  };

  $('#cg-flip').onclick=()=>{
    flip=!flip;
    selected=null;
    draw();
  };

  $('#cg-reset').onclick=()=>{
    game.reset();
    redo=[];
    selected=null;
    draw();
  };

  $('#cg-pgn').onclick=()=>{
    copy(game.pgn());
  };

  draw();
}

// 2. CHESS ANALYSIS
export function chessAnalysis(el){
  el.innerHTML=`
    ${field('FEN posisi','ca-fen',START_FEN)}
    ${action('ca-go','Analisis')}
    <div class="result" data-out>
      Masukkan FEN untuk melihat material dan giliran.
    </div>`;

  $('#ca-go').onclick=()=>{
    const f=$('#ca-fen').value.trim();
    if(!validFen(f)){
      show(el,'FEN tidak valid atau susunan bidak tidak lengkap.');
      return;
    }

    const board=f.split(/\s+/)[0];
    let w=0,b=0;

    for(const c of board){
      const v=VALUES[c.toLowerCase()]||0;
      if(c===c.toUpperCase()&&/[PNBRQ]/.test(c))w+=v;
      else if(/[pnbrq]/.test(c))b+=v;
    }

    show(el,`Giliran: ${f.split(/\s+/)[1]==='w'?'Putih':'Hitam'}
Material Putih: ${w}
Material Hitam: ${b}
Selisih: ${Math.abs(w-b)} poin untuk ${w===b?'imbang':w>b?'Putih':'Hitam'}.
Catatan: ini hitungan material, bukan evaluasi engine.`);
  };
}

// 3. OPENING EXPLORER
const OPENINGS=[
  ['Italian Game','1. e4 e5 2. Nf3 Nc6 3. Bc4','Mengembangkan bidak dengan cepat dan mengincar petak f7.'],
  ['Ruy Lopez','1. e4 e5 2. Nf3 Nc6 3. Bb5','Memberi tekanan pada kuda c6 dan pusat hitam.'],
  ['Sicilian Defense','1. e4 c5','Melawan kendali pusat putih secara asimetris.'],
  ['French Defense','1. e4 e6 2. d4 d5','Menyerang pusat putih dengan ...d5.'],
  ['Caro-Kann Defense','1. e4 c6 2. d4 d5','Membangun struktur yang kokoh dan menantang pusat.'],
  ['Queen’s Gambit','1. d4 d5 2. c4','Menawarkan pion sayap untuk menekan pusat.'],
  ['London System','1. d4 d5 2. Bf4','Sistem pengembangan yang mudah dikenali.'],
  ['King’s Indian Defense','1. d4 Nf6 2. c4 g6 3. Nc3 Bg7','Fianchetto gajah dan siapkan serangan balik.']
];

export function openingExplorer(el){
  el.innerHTML=`
    <div class="field">
      <label for="oe-select">Pilih opening</label>
      <select id="oe-select">
        ${OPENINGS.map((o,i)=>`<option value="${i}">${o[0]}</option>`).join('')}
      </select>
    </div>
    <div class="result" id="oe-out"></div>`;

  const draw=()=>{
    const o=OPENINGS[+$('#oe-select').value];
    $('#oe-out').innerHTML=`
      <strong>${esc(o[0])}</strong>
      <p style="font-family:var(--font-mono)">${esc(o[1])}</p>
      <p>${esc(o[2])}</p>`;
  };

  $('#oe-select').onchange=draw;
  draw();
}

// 4. CHESS PUZZLES
const PUZZLES=[
  {
    q:'Kuda putih di f5 menyerang raja hitam di h6 dan ratu hitam di d6. Tema taktik apa yang paling mungkin?',
    a:['Garpu (fork)','Pin','Skewer'],
    correct:0,
    why:'Garpu adalah serangan satu bidak terhadap dua atau lebih sasaran sekaligus.'
  },
  {
    q:'Gajah mengunci kuda di depan raja sehingga kuda tidak aman bergerak. Ini disebut…',
    a:['Decoy','Pin','Discovered attack'],
    correct:1,
    why:'Pin membatasi gerak bidak karena bidak di belakangnya lebih bernilai.'
  },
  {
    q:'Satu bidak bergerak dan membuka serangan benteng di belakangnya. Ini disebut…',
    a:['Serangan terbuka','Zugzwang','Promosi'],
    correct:0,
    why:'Discovered attack terjadi saat satu bidak membuka garis serangan bidak lain.'
  }
];

export function chessPuzzles(el){
  let i=0;

  el.innerHTML=`
    <div id="cp-q" class="result"></div>
    <div id="cp-options" class="field"></div>
    <div id="cp-feedback" aria-live="polite"></div>
    <div class="tool-actions">
      <button class="btn btn-primary" id="cp-next">Soal berikutnya</button>
    </div>`;

  const draw=()=>{
    const p=PUZZLES[i];
    $('#cp-q').textContent=`Soal ${i+1}/${PUZZLES.length}: ${p.q}`;
    $('#cp-options').innerHTML=p.a.map((x,n)=>
      `<button type="button" class="btn" data-a="${n}" style="margin:4px">${x}</button>`
    ).join('');
    $('#cp-feedback').textContent='';
    $('#cp-next').disabled=true;
  };

  $('#cp-options').onclick=e=>{
    const b=e.target.closest('[data-a]');
    if(!b)return;
    const p=PUZZLES[i];
    $('#cp-feedback').textContent=
      (+b.dataset.a===p.correct?'Benar. ':'Belum tepat. ')+p.why;
    $('#cp-next').disabled=false;
  };

  $('#cp-next').onclick=()=>{
    i=(i+1)%PUZZLES.length;
    draw();
  };

  draw();
}

// 5. BOARD EDITOR
export function boardEditor(el){
  el.innerHTML=`
    ${field('FEN posisi','be-fen',START_FEN)}
    ${action('be-show','Tampilkan papan')}
    <div id="be-board"></div>`;

  $('#be-show').onclick=()=>{
    const f=$('#be-fen').value.trim();
    $('#be-board').innerHTML=validFen(f)
      ?boardHTML(f)
      :'<p class="error-state">Format FEN tidak valid.</p>';
  };

  $('#be-show').click();
}

// 6. FEN CONVERTER
export function fenConverter(el){
  el.innerHTML=`
    <div class="field">
      <label for="fc-fen">FEN</label>
      <textarea id="fc-fen" rows="4">${START_FEN}</textarea>
    </div>
    ${action('fc-check','Validasi FEN')}
    <div class="result" data-out>FEN standar siap diperiksa.</div>
    <button type="button" class="btn" id="fc-copy">Salin FEN</button>`;

  $('#fc-check').onclick=()=>{
    show(el,validFen($('#fc-fen').value)
      ?'Format FEN valid.'
      :'FEN tidak valid. Pastikan 6 bagian, 8 baris, dan satu raja tiap sisi.');
  };

  $('#fc-copy').onclick=()=>{
    copy($('#fc-fen').value.trim());
  };
}

// 7. PGN VIEWER
export function pgnViewer(el){
  el.innerHTML=`
    <div class="field">
      <label for="pv-pgn">Tempel PGN</label>
      <textarea id="pv-pgn" rows="9" placeholder='[Event "Friendly"]&#10;1. e4 e5 2. Nf3 Nc6 *'></textarea>
    </div>
    ${action('pv-go','Baca PGN')}
    <div class="result" id="pv-out">Hasil PGN akan muncul di sini.</div>`;

  $('#pv-go').onclick=()=>{
    const raw=$('#pv-pgn').value.trim();
    if(!raw){
      $('#pv-out').textContent='Masukkan teks PGN.';
      return;
    }

    const headers=[...raw.matchAll(/\[(\w+)\s+"([^"]*)"\]/g)]
      .map(m=>`${m[1]}: ${m[2]}`);

    const moves=raw
      .replace(/\[[^\]]*\]/g,'')
      .replace(/\{[^}]*\}/g,'')
      .replace(/\([^)]*\)/g,'')
      .replace(/\$\d+/g,'')
      .replace(/\s+/g,' ')
      .trim();

    $('#pv-out').textContent=
      (headers.length?headers.join('\n')+'\n\n':'')+
      'Notasi langkah:\n'+moves;
  };
}

// 8. CHESS CLOCK
export function chessClock(el){
  el.innerHTML=`
    <div class="tool-grid-2">
      <div class="field">
        <label for="cc-min">Waktu awal (menit)</label>
        <input id="cc-min" type="number" min="1" max="180" value="5">
      </div>
      <div class="field">
        <label for="cc-inc">Increment (detik)</label>
        <input id="cc-inc" type="number" min="0" max="60" value="0">
      </div>
    </div>

    <div class="tool-grid-2">
      <button class="btn" id="cc-white" style="font-size:1.5rem;padding:24px">
        Putih<br><span>05:00</span>
      </button>
      <button class="btn" id="cc-black" style="font-size:1.5rem;padding:24px">
        Hitam<br><span>05:00</span>
      </button>
    </div>

    <div class="tool-actions">
      <button class="btn btn-primary" id="cc-start">Mulai</button>
      <button class="btn" id="cc-pause">Jeda</button>
      <button class="btn" id="cc-reset">Reset</button>
    </div>
    <p id="cc-status" class="muted">Siap.</p>`;

  let base=300,inc=0,t=[base,base],active=-1,last=0,timer=null;

  const fmt=n=>
    `${Math.floor(n/60).toString().padStart(2,'0')}:${Math.floor(n%60).toString().padStart(2,'0')}`;

  const draw=()=>{
    ['white','black'].forEach((s,i)=>
      $(`#cc-${s}`).querySelector('span').textContent=fmt(t[i]));
  };

  const stop=()=>{
    if(timer)clearInterval(timer);
    timer=null;
  };

  const tick=()=>{
    const now=Date.now();
    if(active<0)return;
    t[active]-=(now-last)/1000;
    last=now;

    if(t[active]<=0){
      t[active]=0;
      active=-1;
      stop();
      $('#cc-status').textContent='Waktu habis.';
    }

    draw();
  };

  $('#cc-start').onclick=()=>{
    if(active<0){
      active=0;
      last=Date.now();
    }
    if(!timer)timer=setInterval(tick,100);
    $('#cc-status').textContent='Jam berjalan.';
  };

  $('#cc-pause').onclick=()=>{
    tick();
    active=-1;
    stop();
    $('#cc-status').textContent='Dijeda.';
  };

  ['white','black'].forEach((s,i)=>{
    $(`#cc-${s}`).onclick=()=>{
      if(active!==i)return;
      tick();
      if(t[i]>0){
        t[i]+=inc;
        active=1-i;
        last=Date.now();
        if(!timer)timer=setInterval(tick,100);
      }
    };
  });

  $('#cc-reset').onclick=()=>{
    stop();
    base=Math.max(60,Math.min(10800,(+$('#cc-min').value||5)*60));
    inc=Math.max(0,Math.min(60,+$('#cc-inc').value||0));
    t=[base,base];
    active=-1;
    draw();
    $('#cc-status').textContent='Jam direset.';
  };

  draw();
}

// 9. MATERIAL CALCULATOR
export function materialCalculator(el){
  const names=[
    ['Pion','p',1],
    ['Kuda','n',3],
    ['Gajah','b',3],
    ['Benteng','r',5],
    ['Menteri','q',9]
  ];

  el.innerHTML=`
    <div class="tool-grid-2">
      <div>
        <h3>Putih</h3>
        ${names.map(([n,k])=>`
          <div class="field">
            <label for="mc-w-${k}">${n} (${VALUES[k]} poin)</label>
            <input type="number" min="0" max="16"
              value="${k==='p'?8:k==='q'?1:2}" id="mc-w-${k}">
          </div>`).join('')}
      </div>

      <div>
        <h3>Hitam</h3>
        ${names.map(([n,k])=>`
          <div class="field">
            <label for="mc-b-${k}">${n} (${VALUES[k]} poin)</label>
            <input type="number" min="0" max="16"
              value="${k==='p'?8:k==='q'?1:2}" id="mc-b-${k}">
          </div>`).join('')}
      </div>
    </div>

    ${action('mc-go','Hitung material')}
    <div class="result" data-out>Masukkan jumlah bidak.</div>`;

  $('#mc-go').onclick=()=>{
    let scores=[];

    for(const side of ['w','b']){
      scores.push(names.reduce((s,[n,k,v])=>
        s+Math.max(0,Math.min(16,+$(`#mc-${side}-${k}`).value||0))*v,0));
    }

    show(el,`Putih: ${scores[0]} poin
Hitam: ${scores[1]} poin
${scores[0]===scores[1]
  ?'Material seimbang.'
  :`Keunggulan ${scores[0]>scores[1]?'Putih':'Hitam'}: ${Math.abs(scores[0]-scores[1])} poin.`}`);
  };
}

// 10. OPENING TRAINER
const TRAIN=[
  {name:'Italian Game',moves:['e4','e5','Nf3','Nc6','Bc4']},
  {name:'Queen’s Gambit',moves:['d4','d5','c4']},
  {name:'Ruy Lopez',moves:['e4','e5','Nf3','Nc6','Bb5']}
];

export function openingTrainer(el){
  let ix=0,step=0;

  el.innerHTML=`
    <div class="field">
      <label for="ot-opening">Pilih opening</label>
      <select id="ot-opening">
        ${TRAIN.map((o,i)=>`<option value="${i}">${o.name}</option>`).join('')}
      </select>
    </div>

    <div class="result" id="ot-prompt"></div>

    <div class="field">
      <label for="ot-answer">Langkah berikutnya (SAN)</label>
      <input id="ot-answer" placeholder="Contoh: Nf3">
    </div>

    ${action('ot-check','Periksa langkah')}
    <div id="ot-feedback" aria-live="polite"></div>
    <button class="btn" id="ot-reset" type="button">Ulangi opening</button>`;

  const draw=()=>{
    $('#ot-prompt').textContent=
      `${TRAIN[ix].name} — ${step} dari ${TRAIN[ix].moves.length} langkah. Urutan: ${TRAIN[ix].moves.slice(0,step).join(' ')||'Mulai dari posisi awal.'}`;
    $('#ot-answer').value='';
  };

  $('#ot-opening').onchange=()=>{
    ix=+$('#ot-opening').value;
    step=0;
    draw();
  };

  $('#ot-check').onclick=()=>{
    const got=$('#ot-answer').value.trim().replace(/[+#?!]/g,'');
    const expected=TRAIN[ix].moves[step];

    if(!expected){
      $('#ot-feedback').textContent=
        'Opening selesai. Tekan ulangi untuk latihan lagi.';
      return;
    }

    if(got===expected){
      step++;
      $('#ot-feedback').textContent='Benar!';
      draw();
    }else{
      $('#ot-feedback').textContent='Belum tepat. Coba lagi.';
    }
  };

  $('#ot-reset').onclick=()=>{
    step=0;
    $('#ot-feedback').textContent='';
    draw();
  };

  draw();
}
