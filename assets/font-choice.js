(function () {
  'use strict';
  // Per-account font choice. Saved in the Google account's profile (user_metadata.unharu_font)
  // so it follows the account to other devices, and cached in this browser for a fast start.
  const FONTS = [
    { id: '', name: '나눔스퀘어', family: '"NanumSquare"', group: 'sans', note: '지금까지 쓰던 기본 글꼴이에요.' },
    { id: 'pretendard', name: '프리텐다드', family: '"Pretendard Variable"', group: 'sans', note: '작은 글씨도 또렷한 고딕체예요.' },
    { id: 'nanum-square-neo', name: '나눔스퀘어 네오', family: '"NanumSquare Neo"', group: 'sans', note: '기본 글꼴을 네이버가 새로 다듬은 버전이에요.' },
    { id: 'suit', name: '수트', family: '"SUIT Variable"', group: 'sans', note: '조금 더 둥글고 단정한 느낌이에요.' },
    { id: 'wanted-sans', name: '원티드 산스', family: '"Wanted Sans Variable"', group: 'sans', note: '시간·금액 같은 숫자가 반듯해요.' },
    { id: 'noto-sans-kr', name: '본고딕', family: '"Noto Sans KR Variable"', group: 'sans', note: '한글과 숫자가 고르게 정돈돼 보여요.' },
    { id: 'gowun-dodum', name: '고운돋움', family: '"Gowun Dodum"', group: 'sans', note: '얇고 곧은 획이 차분한 느낌을 줘요.' },
    { id: 'maru-buri', name: '마루 부리', family: '"Maru Buri"', group: 'serif', note: '화면에서 글을 읽기 좋게 만든 명조체예요.' },
    { id: 'gowun-batang', name: '고운바탕', family: '"Gowun Batang"', group: 'serif', note: '부드러운 획 끝과 넉넉한 글자 사이가 돋보여요.' },
    { id: 'nanum-myeongjo', name: '나눔명조', family: '"Nanum Myeongjo"', group: 'serif', note: '획의 굵기 차이가 뚜렷한 명조체예요.' },
    { id: 'nanum-pen', name: '나눔손글씨펜', family: '"Nanum Pen Script"', group: 'handwriting', note: '펜으로 일기에 적은 듯 가볍고 자연스러워요.' },
    { id: 'yeon-sung', name: '연성체', family: '"Yeon Sung"', group: 'handwriting', note: '붓으로 쓴 듯 획이 부드럽게 이어져요.' },
    { id: 'kirang-haerang', name: '기랑해랑체', family: '"Kirang Haerang"', group: 'handwriting', note: '획과 글자의 높낮이가 자유로운 손글씨예요.' },
    { id: 'jua', name: '주아체', family: '"Jua"', group: 'display', note: '둥근 획이 작은 간판 글씨처럼 친근해요.' },
    { id: 'do-hyeon', name: '도현체', family: '"Do Hyeon"', group: 'display', note: '각진 글자 모양이 제목에서 선명하게 보여요.' },
    { id: 'black-han-sans', name: '검은고딕', family: '"Black Han Sans"', group: 'display', note: '두껍고 묵직해서 눈에 잘 띄어요.' },
  ];
  const GROUPS = [['sans', '고딕'], ['serif', '명조'], ['handwriting', '손글씨'], ['display', '제목용']];
  const valid = (id) => FONTS.some((font) => font.id === id);
  const LAST_KEY = 'unharu-font-v1:last';
  const client = window.DAYFLOW_SUPABASE_CLIENT || null;
  const testMode = typeof IS_TEST_MODE !== 'undefined' && IS_TEST_MODE;
  let userId = '';
  let saved = '';
  let draft = '';

  function keyFor(id) { return 'unharu-font-v1:' + (id || (testMode ? 'test' : 'guest')); }
  function readLocal(key) {
    try { const value = localStorage.getItem(key); return value !== null && valid(value) ? value : null; }
    catch { return null; }
  }
  function writeLocal(id) {
    try { localStorage.setItem(keyFor(userId), id); localStorage.setItem(LAST_KEY, id); } catch {}
  }
  function apply(id) {
    if (id) document.documentElement.dataset.font = id;
    else delete document.documentElement.dataset.font;
  }

  // Apply the last font used in this browser right away, before the account finishes loading.
  saved = readLocal(testMode ? keyFor('') : LAST_KEY) || '';
  apply(saved);

  function sessionChanged(session) {
    userId = session?.user?.id || '';
    const remote = session?.user?.user_metadata?.unharu_font;
    if (typeof remote === 'string' && valid(remote)) {
      saved = remote;
      writeLocal(saved);
    } else {
      saved = readLocal(keyFor(userId)) || '';
    }
    if (!dialog.open) apply(saved);
  }

  const dialog = document.createElement('dialog');
  dialog.id = 'font-settings-dialog';
  dialog.setAttribute('aria-labelledby', 'font-settings-title');
  dialog.innerHTML = `<div class="font-heading"><h2 id="font-settings-title">글꼴 설정</h2><button type="button" id="font-close">닫기</button></div>
    <p>마음에 드는 글꼴을 고르면 바로 미리 볼 수 있어요. 저장하면 이 계정으로 로그인한 모든 기기에 적용돼요.</p>
    <div class="font-groups" id="font-groups" role="group" aria-label="글꼴 종류"></div>
    <div class="font-options" id="font-options" role="radiogroup" aria-label="글꼴 선택"></div>
    <p id="font-feedback" role="status" aria-live="polite"></p>
    <div class="font-footer"><button type="button" id="font-cancel">취소</button><button type="button" id="font-save">이 글꼴로 저장</button></div>`;
  document.body.append(dialog);
  const q = (id) => document.getElementById(id);
  const feedback = (message, state = '') => { q('font-feedback').textContent = message; q('font-feedback').dataset.state = state; };

  for (const [id, label] of GROUPS) {
    const button = document.createElement('button');
    button.type = 'button'; button.dataset.fontGroup = id; button.textContent = label;
    button.addEventListener('click', () => showGroup(id));
    q('font-groups').append(button);
  }

  function showGroup(group) {
    for (const button of q('font-groups').children) button.setAttribute('aria-pressed', String(button.dataset.fontGroup === group));
    const options = q('font-options');
    options.replaceChildren();
    for (const font of FONTS.filter((item) => item.group === group)) {
      const label = document.createElement('label');
      label.className = 'font-option';
      const radio = document.createElement('input');
      radio.type = 'radio'; radio.name = 'app-font'; radio.value = font.id; radio.checked = font.id === draft;
      radio.addEventListener('change', () => {
        draft = font.id;
        apply(draft);
        feedback(`${font.name} 미리 보는 중`);
      });
      const text = document.createElement('span');
      text.style.fontFamily = font.family + ', sans-serif';
      const name = document.createElement('strong'); name.textContent = font.name + (font.id ? '' : ' (기본)');
      const sample = document.createElement('span'); sample.className = 'font-sample'; sample.textContent = '오늘 14:30 치과 예약 · 점심 12,500원';
      const note = document.createElement('small'); note.textContent = font.note;
      text.append(name, sample, note);
      label.append(radio, text);
      options.append(label);
    }
  }

  function open() {
    if (dialog.open) return;
    draft = saved;
    showGroup(FONTS.find((font) => font.id === saved).group);
    feedback('');
    dialog.showModal();
    dialog.querySelector('input[name=app-font]:checked')?.focus();
  }
  function close() { dialog.close(); apply(saved); }
  dialog.addEventListener('close', () => apply(saved));
  for (const id of ['font-close', 'font-cancel']) q(id).addEventListener('click', close);

  q('font-save').addEventListener('click', async () => {
    const choice = draft;
    const button = q('font-save');
    saved = choice;
    writeLocal(choice);
    if (!client || !userId) {
      close();
      showToast('글꼴을 바꿨어요', '이 브라우저에 저장했어요.');
      return;
    }
    button.disabled = true;
    feedback('내 계정에 저장하고 있어요…');
    const owner = userId;
    const { error } = await client.auth.updateUser({ data: { unharu_font: choice } });
    button.disabled = false;
    if (owner !== userId) return;
    if (error) {
      console.error('DAYFLOW font save failed', error);
      feedback('이 기기에는 적용했지만 계정에는 저장하지 못했어요. 인터넷 연결을 확인한 뒤 다시 저장해 주세요.', 'error');
      return;
    }
    close();
    showToast('글꼴을 바꿨어요', '이 계정으로 로그인한 다른 기기에도 적용돼요.');
  });

  if (client) {
    client.auth.onAuthStateChange((_event, session) => { window.setTimeout(() => sessionChanged(session), 0); });
    client.auth.getSession().then(({ data }) => sessionChanged(data?.session)).catch(() => {});
  }

  q('font-menu')?.addEventListener('click', open);
  window.DAYFLOW_FONT_SETTINGS = Object.freeze({ open, fonts: FONTS.map((font) => font.id), current: () => saved });
})();
