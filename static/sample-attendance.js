'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const key = 'eum-school-sample-attendance-v1';
  const format = 'eum-school-sample';
  const options = ['미기록', '출석', '결석'];
  const blank = () => [Array(5).fill(0), Array(5).fill(0)];
  const wrap = weeks => ({format, version: 1, weeks});
  const valid = data => data && typeof data === 'object' && Object.keys(data).length === 3 && data.format === format && data.version === 1 && Array.isArray(data.weeks) && data.weeks.length === 2 && data.weeks.every(row => Array.isArray(row) && row.length === 5 && row.every(v => Number.isInteger(v) && v >= 0 && v <= 2));
  let state = blank(), pending = null, previewBase = null, readGeneration = 0;
  const tell = (message, error = false) => { $('feedback').textContent = message; $('feedback').dataset.error = String(error); };
  const read = () => {
    const raw = localStorage.getItem(key);
    if (raw === null) return blank();
    const data = JSON.parse(raw);
    if (!valid(data)) throw Error('invalid');
    return data.weeks;
  };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const locked = action => (navigator.locks?.request ? navigator.locks.request(key, action) : Promise.resolve().then(action)).catch(() => tell('저장 상태를 확인하지 못했습니다. 기존 기록은 바뀌지 않았습니다.', true));
  try { state = read(); } catch { tell('저장 기록을 읽을 수 없습니다. 이전 샘플 백업이 있으면 복원해 주세요.', true); }
  const selectRow = () => +$('week').value;
  const pickers = [];
  const draw = () => {
    const week = selectRow();
    state[week].forEach((value, i) => { pickers[i].value = String(value); });
    $('count').textContent = '저장된 기록 ' + state[week].filter(Boolean).length + '/5명';
  };
  for (let i = 0; i < 5; i++) {
    const row = document.createElement('div'), label = document.createElement('label'), menu = document.createElement('select');
    row.className = 'student';
    menu.id = 'student-' + (i + 1); label.htmlFor = menu.id; label.textContent = '가상 학생 ' + (i + 1);
    options.forEach((label, value) => menu.add(new Option(label, String(value))));
    row.append(label, menu); $('students').append(row); pickers.push(menu);
  }
  const commit = data => {
    try { localStorage.setItem(key, JSON.stringify(wrap(data))); state = data; draw(); return true; }
    catch { tell('저장하지 못했습니다. 브라우저 저장 설정을 확인해 주세요. 기존 기록은 바뀌지 않았습니다.', true); return false; }
  };
  let lastWeek = 0;
  $('week').addEventListener('change', () => {
    if (pickers.some((menu, i) => +menu.value !== state[lastWeek][i]) && !confirm('저장하지 않은 변경이 있습니다. 다른 주로 이동할까요?')) { $('week').value = lastWeek; return; }
    lastWeek = selectRow(); draw(); tell('');
  });
  $('save').addEventListener('click', () => {
    const week = selectRow(), base = state[week].slice(), draft = pickers.map(menu => +menu.value);
    if (same(draft, base)) { tell('저장할 변경이 없습니다.'); return; }
    locked(() => {
      const next = read();
      if (!same(next[week], base)) {
        state = next; draw();
        tell('다른 탭에서 같은 주의 기록을 바꿨습니다. 최신 기록을 불러왔습니다. 확인하고 다시 입력해 주세요.', true);
        return;
      }
      next[week] = draft;
      if (commit(next)) tell((week + 1) + '주차 출석을 이 브라우저에 저장했습니다.');
    });
  });
  $('export').addEventListener('click', () => {
    let saved;
    try { saved = read(); } catch { tell('현재 저장 기록을 읽지 못해 백업하지 않았습니다.', true); return; }
    const url = URL.createObjectURL(new Blob([JSON.stringify(wrap(saved), null, 2)], {type:'application/json'}));
    const link = document.createElement('a'); link.href = url; link.download = 'eum-school-sample-backup.json';
    document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    tell('저장된 샘플 기록의 백업 파일을 만들었습니다. 내려받은 파일을 확인해 주세요.');
  });
  const clearPending = () => { ++readGeneration; pending = null; $('preview').hidden = true; $('import').value = ''; };
  $('import').addEventListener('change', async () => {
    const generation = ++readGeneration;
    pending = null; $('preview').hidden = true; tell('');
    const file = $('import').files[0];
    if (!file) return;
    try {
      if (file.size > 4096) throw Error('size');
      const data = JSON.parse(await file.text());
      if (generation !== readGeneration) return;
      if (!valid(data)) throw Error('format');
      pending = data.weeks;
      try { previewBase = localStorage.getItem(key); } catch { throw Error('read'); }
      $('restore-summary').textContent = '1주차 ' + pending[0].filter(Boolean).length + '명 · 2주차 ' + pending[1].filter(Boolean).length + '명. 복원하면 기존 샘플 기록을 이 내용으로 바꿉니다.';
      let current = null;
      try { current = previewBase === null ? wrap(blank()) : JSON.parse(previewBase); } catch { /* A valid backup can recover a malformed saved record. */ }
      if (valid(current) && same(pending, current.weeks)) $('restore-summary').textContent += ' 현재 저장된 내용과 같습니다.';
      $('preview').hidden = false; $('apply').focus();
    } catch { if (generation === readGeneration) { clearPending(); tell('이 체험에서 만든 샘플 백업이 아닙니다. 기존 기록은 바뀌지 않았습니다.', true); } }
  });
  $('apply').addEventListener('click', () => {
    if (!pending) return;
    const data = pending, base = previewBase, generation = readGeneration;
    locked(() => {
      if (readGeneration !== generation) return;
      if (localStorage.getItem(key) !== base) { clearPending(); $('import').focus(); tell('다른 탭에서 저장 기록이 바뀌었습니다. 백업 파일을 다시 선택해 주세요.', true); return; }
      if (commit(data)) { clearPending(); $('import').focus(); tell('샘플 백업을 복원했습니다.'); }
    });
  });
  $('cancel').addEventListener('click', () => { clearPending(); $('import').focus(); tell('복원을 취소했습니다. 기존 기록은 그대로입니다.'); });
  draw();
})();
