import { act, allowed, createLab, gate } from './engine.mjs';
import { icon } from './icons.mjs';

const $ = id => document.getElementById(id);
const dialog = document.querySelector('dialog');
let spanish = navigator.language.startsWith('es');
const t = (en, es) => spanish ? es : en;
let state;
let view = 'diff';
let busy = false;
const short = hash => hash.slice(0, 10);
const safe = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const idOf = receipt => `r${receipt.revision} · ${short(receipt.hash)}`;
const button = (action, label, symbol, cls = '') =>
  `<button class="${cls}" data-act="${action}">${symbol ? icon(symbol) : ''}${label}</button>`;

function progress() {
  const done = state.stage === 'merged';
  const g = gate(state);
  const pending = t('Waiting', 'En espera');
  const complete = t('Delivered', 'Entregado');
  const row = (id, symbol, label, status, color, action = '') => {
    const tag = action ? 'button' : 'div';
    return `<${tag} class="node ${id} ${color}" ${action ? `data-act="${action}"` : ''}>
      <span class="glyph">${icon(symbol, 25)}</span>
      <span><b>${label}</b><small>${status}${action ? icon('arrow', 14) : ''}</small></span>
    </${tag}>`;
  };
  const worker = (key, label, deliver) => row(key, key, label,
    state[key] ? complete : allowed(state, key) ? deliver : pending,
    state[key] ? 'done' : key === 'code' ? 'blue' : 'cyan', allowed(state, key) ? key : '');
  // Each path follows the centerline of the named grid rows at both breakpoints.
  const wires = `<svg class="wires" viewBox="0 0 1000 260" preserveAspectRatio="none" aria-hidden="true">
    <path class="upper" d="M115 130H192C255 130 220 67 288 67H480C548 67 511 130 576 130H668"/>
    <path class="lower" d="M115 130H192C255 130 220 193 288 193H480C548 193 511 130 576 130H668"/>
    <path class="last" d="M668 130H890"/>
  </svg>
  <svg class="wires mobile" viewBox="0 0 340 310" preserveAspectRatio="none" aria-hidden="true">
    <path class="upper" d="M170 43V76Q170 95 150 95H100Q85 95 85 112V238"/>
    <path class="lower" d="M170 43V76Q170 95 193 95H239Q255 95 255 112V190Q255 209 234 209H106Q85 209 85 229V256"/>
    <path class="last" d="M85 256H255"/>
  </svg>`;
  return wires + row('lead','plan',t('Coordinator','Coordinador'),
    g === 'idle' ? t('Task ready','Tarea lista') : t('Work split','Tareas asignadas'),'indigo') +
    worker('code',t('Code agent','Agente de código'),t('Submit patch','Enviar cambio')) +
    worker('spec',t('Test agent','Agente de pruebas'),t('Submit tests','Enviar pruebas')) +
    row('bundle','cube',t('Candidate','Versión'),state.revision ? idOf(state) : pending, state.revision ? 'indigo' : '') +
    row('reviewer',done ? 'check' : 'shield',t('Review','Revisión'),
      done ? t('Merged','Integrado') : g === 'ready' ? t('Approved','Aprobada') :
      g === 'unreviewed' ? t('Your turn','Tu turno') : pending, done || g === 'ready' ? 'done' : 'gold');
}

function nextStep() {
  const g = gate(state);
  const both = !state.code && !state.spec;
  const edit = button('edit',t('Change code','Cambiar código'),'edited','outline');
  const approve = button('review',t('Review code','Revisar código'),'shield','primary');
  const test = button('test',t('Run 5 tests','Ejecutar 5 pruebas'),'play','primary');
  const final = button('merge',t('Simulate merge','Simular integración'),'branch','primary');
  const steps = {
    idle: [t('Assign two independent tasks','Asigna dos tareas independientes'),
      t('One agent writes the shipping rule. The other defines the tests.',
        'Un agente escribe la regla de envío y el otro define las pruebas.'),
      button('dispatch',t('Start agents','Iniciar agentes'),'play','primary')],
    working: [t('Collect both contributions','Recibe las dos entregas'),
      both ? t('Select either agent above to collect its work first.','Elige arriba qué agente entrega primero.') :
        t('The coordinator needs both files to build a candidate.','El coordinador necesita ambos archivos para crear una versión.'),
      both ? button('both',t('Collect both','Recibir ambas'),'branch','primary') :
        button('remaining',t('Collect remaining file','Recibir el otro archivo'),'arrow','primary')],
    untested: [t('A candidate is ready','La versión está lista'),
      t('Check both sides of the $50 boundary and the exact threshold.','Comprueba el límite de $50 y los importes a ambos lados.'),edit + test],
    failed: [t('The $50 test failed','Falló la prueba de $50'),
      t('The new code charges $5 at exactly $50. Fix the comparison before review.',
        'El cambio cobra $5 justo en $50. Corrige la comparación antes de revisar.'),
      button('fix',t('Apply fix','Aplicar corrección'),'code','primary')],
    stale: [t('The code changed','El código cambió'),
      t('Previous evidence belongs to another revision. Test and review this one.',
        'La evidencia anterior corresponde a otra versión. Prueba y revisa esta.'),test],
    unreviewed: [t('All five tests passed','Las cinco pruebas pasaron'),
      t('Inspect the diff and approve only this revision.','Revisa los cambios y aprueba solo esta versión.'), edit + approve],
    ready: [t('All three fingerprints match','Las tres huellas coinciden'),
      t('Try changing the code now to see the approval expire, or simulate a merge.',
        'Cambia el código para ver cómo caduca la aprobación o simula la integración.'),edit + final],
    merged: [t('Merge simulated','Integración simulada'),
      t('You merged exactly what you tested and approved. No remote files changed.',
        'Integraste la versión probada y aprobada. Ningún archivo remoto cambió.'),
      button('export',t('Save evidence','Descargar evidencia'),'download','primary')]
  };
  const [title, description, actions] = steps[g];
  return `<div class="explain"><strong>${title}</strong><p>${description}</p></div>
    <div class="actions">${actions}</div>`;
}

const money = n => '$' + (n / 100).toFixed(2);
function diff() {
  const lines = (state.patch ?? state.source).split('\n');
  const changed = state.revision || state.patch;
  const body = lines.slice(1, -1).map(s => [changed ? '+' : ' ', s]);
  if (changed) body.unshift(['-', state.baseSource.split('\n')[1]]);
  const code = [[' ', lines[0]], ...body, [' ', lines.at(-1)]].map(([sign, line]) => {
    const highlighted = safe(line).replace(/\b(function|return|if)\b/g,'<em>$1</em>').replace(/\b(\d+)\b/g,'<i>$1</i>');
    return `<span class="line ${sign === '+' ? 'plus' : sign === '-' ? 'minus' : ''}"><span>${sign}</span><code>${highlighted}</code></span>`;
  });
  const fileStatus = state.patch ? t('Isolated patch','Cambio aislado') : state.revision ? `r0 → r${state.revision}` : t('Base version','Versión base');
  return `<div class="file">${icon('file',16)} shipping.js <span>${fileStatus}</span></div>
    <div class="codebox" dir="ltr">${code.join('')}</div>
    <p class="note">${t('Requirement · Charge $5 below $50 and nothing from $50 up. Values in cents.',
      'Requisito · Cobrar $5 por debajo de $50 y ofrecer envío gratis desde $50. Valores en centavos.')}</p>`;
}

function tests() {
  const receipt = state.test;
  const heading = receipt ? `${t('Tested','Probada')} · ${idOf(receipt)}` :
    state.spec ? t('Test agent · Not run yet','Agente de pruebas · Sin ejecutar') :
      t('Test plan · Awaiting agent','Plan de pruebas · Pendiente de entrega');
  const rows = (receipt?.results ?? state.cases).map(r => `<tr>
    <td>${money(r.input)}</td><td>${money(r.expected)}</td>
    <td>${receipt ? money(r.actual) : '—'}</td>
    <td class="${r.pass ? 'good' : 'bad'}">${receipt ? r.pass ? t('Pass','Pasa') : t('Fail','Falla') : ''}</td></tr>`);
  return `<p class="file">${heading}${receipt && receipt.hash !== state.hash ? t(' · Outdated',' · Anterior') : ''}</p>
    <table><thead><tr><th>${t('Order','Pedido')}</th><th>${t('Expected','Esperado')}</th>
    <th>${t('Actual','Obtenido')}</th><th>${t('Result','Estado')}</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

function history() {
  const events = {
    dispatch:t('Assigned parallel tasks','Tareas en paralelo'),
    spec:t('Test agent submitted five cases','El agente entregó cinco pruebas'),
    code:t('Code agent submitted the patch','El agente entregó el cambio'),
    test:t('Ran five checks','Se ejecutaron cinco pruebas'),
    approve:t('Reviewer approved','Aprobación registrada'),
    refactor:t('Refactored shipping rule','Regla reescrita'),
    regress:t('Changed the comparison','Se modificó la comparación'),
    fix:t('Restored inclusive threshold','Se corrigió el límite'),
    merge:t('Simulated merge','Integración simulada')
  };
  const rows = state.history.map((e,i) => `<li><small>${String(i+1).padStart(2,'0')}</small>${events[e.action]}<code>${idOf(e)}</code></li>`);
  return rows.length ? `<ol>${rows.reverse().join('')}</ol>` :
    `<p class="note">${t('Start the agents to record the first event.','Inicia los agentes para registrar el primer evento.')}</p>`;
}

function ledger() {
  const g = gate(state);
  const matching = g === 'ready' || g === 'merged';
  const status = g === 'merged' ? t('Merged','Integrado') :
    matching ? t('Ready to merge','Listo para integrar') : t('Merge blocked','Bloqueado');
  const line = (label, receipt) => {
    const stale = receipt && receipt.hash !== state.hash;
    const negative = stale || receipt?.passed === false;
    const msg = !receipt ? t('Pending','Pendiente') : stale ? t('Outdated','Anterior') :
      negative ? t('Failed','Falló') : '';
    return `<div class="entry ${negative ? 'negative' : ''}">
      <span>${label}</span>${receipt ? `<code data-hash="${receipt.hash}">${idOf(receipt)}</code>` : ''}
      <small>${msg || icon('check',16)}</small></div>`;
  };
  return `<div class="ledger-head"><h2 id="check">${t('Revision check','Verificación')}</h2>
    <span class="status ${matching ? 'ok' : ''}">${icon(matching ? 'check' : 'lock',15)}${status}</span></div>
    ${line(t('Current','Actual'),state.revision ? state : null)}
    ${line(t('Tested','Probada'),state.test)}
    ${line(t('Approved','Aprobada'),state.approval)}
    ${button('proof',t('Inspect SHA-256 fingerprints','Ver huellas SHA-256'),'arrow','proof')}`;
}

function render() {
  document.documentElement.lang = spanish ? 'es' : 'en';
  document.body.dataset.gate = gate(state);
  $('help').innerHTML = icon('help') + `<span>${t('How it works','Cómo funciona')}</span>`;
  $('help').setAttribute('aria-label', t('How it works','Cómo funciona'));
  $('lang').textContent = t('ES','EN');
  $('lang').setAttribute('aria-label',t('Cambiar a español','Switch to English'));
  $('reset').innerHTML = icon('reset',16) + t('Reset','Reiniciar');
  $('pr').innerHTML = icon('branch',16) + ' checkout / shipping <span>PR #42</span>';
  $('title').textContent = t('Verify the code you approve','Verifica el código que apruebas');
  $('subtitle').textContent = t('Coordinate two agents. Merge only the revision you tested and approved.',
    'Coordina dos agentes. Integra solo la versión que probaste y aprobaste.');
  $('scope').textContent = t('Simulated agents and merge. Real tests run locally in your browser.',
    'Agentes e integración simulados. Las pruebas se ejecutan en tu navegador.');
  $('flow').parentElement.setAttribute('aria-label',t('Agent workflow','Flujo de agentes'));
  $('flow').innerHTML = progress();
  $('prompt').innerHTML = nextStep();
  $('views').setAttribute('aria-label',t('Inspect the change','Inspeccionar el cambio'));
  $('views').innerHTML = [['diff',t('Code','Código'),'code'],['tests',t('Tests','Pruebas'),'spec'],
    ['history',t('History','Historial'),'history']].map(([key,name,symbol]) =>
      `<button data-act="${key}" aria-pressed="${view === key}">${icon(symbol,16)}${name}</button>`).join('');
  $('contents').innerHTML = ({diff, tests, history})[view]();
  $('ledger').innerHTML = ledger();
  $('announce').textContent = $('prompt').querySelector('.explain').textContent;
}

function proof() {
  const receipts = [state, state.test, state.approval];
  const labels = [state.revision ? t('Current','Actual') : t('Base version','Versión base'),t('Tested','Probada'),t('Approved','Aprobada')];
  return `<p>${t('Each fingerprint covers the function source, the five cases, the revision number and the previous fingerprint. The full values must match and all tests must pass.',
    'Cada huella incluye el código de la función, los cinco casos, el número de versión y la huella anterior. Las tres huellas deben coincidir por completo y todas las pruebas deben pasar.')}</p>` +
    receipts.map((receipt,i) => `<h3>${labels[i]}</h3><code class="hash">${receipt?.hash ?? '—'}</code>`).join('') +
    button('export',t('Save evidence','Descargar evidencia'),'download','outline');
}

function openPanel(which) {
  let title;
  let content;
  if (which === 'help') {
    title = t('How it works','Cómo funciona');
    const steps = spanish ? [
      'El coordinador asigna el código y las pruebas a dos agentes simulados. Decide cuál entrega primero.',
      'Ejecuta cinco pruebas reales en el navegador. El agente debe ofrecer envío gratis a partir de $50, incluido el límite.',
      'Revisa el cambio y apruébalo. Después, cambia el código. Incluso una reescritura equivalente exige otras pruebas y una nueva aprobación.',
      'Compara las huellas de las tres versiones antes de simular la integración. Puedes exportar el registro de esta sesión.'] : [
      'The coordinator assigns code and tests to separate simulated agents. You decide who delivers first.',
      'Run five real checks in the browser. Shipping must be free at exactly $50 and above.',
      'Review the diff and approve it. Then change the code. Even an equivalent rewrite requires fresh tests and approval.',
      'Compare all three fingerprints before simulating a merge. You can export a record of this session.'];
    content = steps.map((step,i) => `<p><b>0${i+1}.</b> ${step}</p>`).join('');
  } else if (which === 'edit') {
    title = t('Make another change','Haz otro cambio');
    const choices = [
      ['refactor',t('Refactor','Refactorizar'),t('Use an early return. The behavior should stay the same.','Usa un retorno anticipado. El resultado debería ser idéntico.')],
      ['regress',t('Introduce a bug','Introducir un error'),t('Use a strict > comparison. What happens at exactly $50?','Usa una comparación estricta con >. ¿Qué ocurre justo en $50?')],
      ['fix',t('Restore the original patch','Restaurar el primer cambio'),t('Use the inclusive comparison again.','Vuelve a incluir el importe límite.')]
    ];
    content = choices.filter(([id]) => allowed(state,id)).map(([id,label,hint]) =>
      button(id, `<span><b>${label}</b><small>${hint}</small></span>`,'code','choice')).join('');
  } else if (which === 'review') {
    title = t('Review the tested revision','Revisa la versión probada');
    content = `<div class="editor">${diff()}</div><p>${t('5 of 5 checks passed. Approval applies only to this fingerprint.',
      'Pasaron las cinco pruebas. Tu aprobación se aplica solo a esta huella.')}</p>
      <code class="hash">${state.hash}</code>${button('approve',t('Approve revision','Aprobar versión'),'check','primary')}`;
  } else {
    title = t('Revision fingerprints','Huellas de las versiones');
    content = proof();
  }
  dialog.innerHTML = `<div class="dialog-title"><h2 id="modalTitle">${title}</h2>
    <button data-act="close" aria-label="${t('Close','Cerrar')}">${icon('close')}</button></div>${content}`;
  dialog.showModal();
}

function download() {
  const { revision, parent, source, cases } = state;
  const manifest = { version: 1, revision, parent, source, cases };
  const evidence = JSON.stringify({ simulation: true, algorithm: 'SHA-256', gate: gate(state), manifest, ...state }, null, 2);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([evidence], {type: 'application/json'}));
  a.download = `review-r${state.revision}-${short(state.hash)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

async function execute(action) {
  if (action === 'reset') {
    state = await createLab();
    view = 'diff';
  } else if (action === 'language') {
    spanish = !spanish;
  } else if (['diff','tests','history'].includes(action)) {
    view = action;
  } else {
    const steps = action === 'both' ? ['code','spec'] :
      action === 'remaining' ? [state.code ? 'spec' : 'code'] : [action];
    let next = state;
    for (const id of steps) next = await act(next,id);
    state = next;
    const inspectTests = action === 'test' || (action === 'spec' && state.stage === 'working');
    view = inspectTests ? 'tests' : action === 'merge' ? 'history' : 'diff';
  }
}

function fail() {
  $('error').textContent = t('Unable to finish. Reload this page over HTTPS or localhost and try again.',
    'No se pudo completar la operación. Vuelve a abrir esta página por HTTPS o localhost.');
  $('error').hidden = false;
}

document.addEventListener('click', async event => {
  const trigger = event.target.closest('button[data-act]');
  if (!trigger || busy || !state) return;
  const action = trigger.dataset.act;
  if (action === 'close') return dialog.close();
  if (action === 'export') return download();
  if (['edit','review','proof','help'].includes(action)) return openPanel(action);
  busy = true;
  try {
    await execute(action);
    if (dialog.open) dialog.close();
    render();
    if (!trigger.isConnected) {
      const destination = ['diff','tests','history'].includes(action)
        ? $('views').querySelector('[aria-pressed="true"]') : $('prompt').querySelector('.primary');
      destination?.focus({preventScroll: true});
    }
  } catch {
    fail();
  } finally {
    busy = false;
  }
});

execute('reset').then(render).catch(fail);
