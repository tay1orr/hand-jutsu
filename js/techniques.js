// 술식 목록. 화면 글 · 안내 · 음성 파일 이름 · 키보드 단축키를 한곳에 둔다.
// kind: 'domain' = 영역(3초쯤 뒤 저절로 풀림 · 주먹이나 Esc 로 먼저 풀기) · 'attack' = 한 번 펼쳐지고 저절로 끝남
// how: 화면에 크게 띄우는 한 줄(어떻게 하는 손 모양인지) · then: 기술이 나간 뒤 손으로 더 하면 날아가는 술식의 할 일
// voiceNames: 음성 폴더에서 이 이름이 들어간 파일을 이 술식의 외침으로 쓴다.

export const TECHNIQUES = [
  {
    id: 'void', key: '1', kind: 'domain', work: '주술회전', user: '고죠 사토루',
    name: '무량공처', hanja: '無量空処', chant: '영역전개 — 무량공처',
    guide: '한 손 검지와 중지를 꼬아 세우고 나머지는 접어요.',
    how: '한 손 검지와 중지를 꼬아 세워요',
    voiceNames: ['void', '무량공처', 'muryokusho', 'muryoukuusho'],
  },
  {
    id: 'shrine', key: '2', kind: 'domain', work: '주술회전', user: '료멘 스쿠나',
    name: '복마어주자', hanja: '伏魔御廚子', chant: '영역전개 — 복마어주자',
    guide: '두 손 다 검지와 새끼만 세워요.\n두 손을 모아 검지 끝을 맞대요.',
    how: '두 손 검지와 새끼만 세워 검지 끝을 맞대요',
    voiceNames: ['shrine', '복마어주자', 'fukuma'],
  },
  {
    id: 'garden', key: '3', kind: 'domain', work: '주술회전', user: '후시구로 메구미',
    name: '감합암예정', hanja: '嵌合暗翳庭', chant: '영역전개 — 감합암예정',
    guide: '손등을 보이고 엄지끼리 걸어요.\n손가락은 새 날개처럼 펼쳐요.',
    how: '손등을 보이고 엄지를 걸어 날개처럼 펴요',
    voiceNames: ['garden', '감합암예정', 'kangou', 'chimera'],
  },
  {
    id: 'perfection', key: '4', kind: 'domain', work: '주술회전', user: '마히토',
    name: '자폐원돈과', hanja: '自閉円頓裹', chant: '영역전개 — 자폐원돈과',
    guide: '두 손바닥을 활짝 펴서 들고 양옆으로 크게 벌려요.',
    how: '두 손을 활짝 펴서 양옆으로 벌려요',
    voiceNames: ['perfection', '자폐원돈과', 'jihei'],
  },
  {
    id: 'love', key: '5', kind: 'domain', work: '주술회전', user: '옷코츠 유타',
    name: '진안상애', hanja: '真贋相愛', chant: '영역전개 — 진안상애',
    guide: '두 손 새끼손가락을 걸어 약속해요.',
    how: '두 손 새끼손가락을 걸어 약속해요',
    voiceNames: ['love', '진안상애', 'shingan'],
  },
  {
    id: 'purple', key: '6', kind: 'attack', work: '주술회전', user: '고죠 사토루',
    name: '허식 ‘자’', hanja: '虚式 茈', chant: '허식 — 자',
    guide: '두 손 검지만 세워요.\n두 손끝을 모으면 보라색이 되고, 손을 펴면 날아가요.',
    how: '두 손 모두 검지만 세워요',
    then: '손끝을 모았다가 활짝 펴요!',
    voiceNames: ['purple', '허식', 'murasaki', 'hollow'],
  },
  {
    id: 'fuga', key: '7', kind: 'attack', work: '주술회전', user: '료멘 스쿠나',
    name: '푸가', hanja: '開', chant: '푸가',
    guide: '한 손은 활짝 펴고, 다른 손은 주먹을 쥐어 벌려요.\n활시위를 놓듯 주먹을 펴면 날아가요.',
    how: '한 손은 펴고 다른 손은 주먹 쥐어 벌려요',
    then: '주먹을 활짝 펴요!',
    voiceNames: ['fuga', '푸가'],
  },
  {
    id: 'rasengan', key: '8', kind: 'attack', work: '나루토', user: '우즈마키 나루토',
    name: '라센간', hanja: '螺旋丸', chant: '라센간!',
    guide: '아래 손을 펴고 다른 손을 그 위에 얹어요.\n손을 앞으로 밀면 날아가요.',
    how: '공을 감싸듯 두 손을 위아래로 마주 대요',
    then: '손을 앞으로 쭉 밀어요!',
    voiceNames: ['rasengan', '라센간', '나선환'],
  },
  {
    id: 'chidori', key: '9', kind: 'attack', work: '나루토', user: '우치하 사스케',
    name: '치도리', hanja: '千鳥', chant: '치도리!',
    guide: '한 손으로 다른 손의 손목을 잡아요.\n잡은 손을 놓고 찌르면 날아가요.',
    how: '한 손으로 다른 손의 손목을 잡아요',
    then: '손을 놓고 앞으로 찔러요!',
    voiceNames: ['chidori', '치도리'],
  },
  {
    id: 'clone', key: '0', kind: 'attack', work: '나루토', user: '우즈마키 나루토',
    name: '그림자 분신술', hanja: '影分身の術', chant: '그림자 분신술!',
    guide: '두 손 검지와 중지를 세워 십자로 겹쳐요.',
    how: '두 손 검지와 중지를 세워 십자로 겹쳐요',
    voiceNames: ['clone', '분신', 'kagebunshin'],
  },
  {
    id: 'fireball', key: '-', kind: 'attack', work: '나루토', user: '우치하 사스케',
    name: '화둔 호화구술', hanja: '火遁・豪火球の術', chant: '화둔, 호화구술!',
    guide: '엄지와 검지로 고리를 만들어 입 앞에 대요.\n두 손 검지와 중지를 모아 세워도 돼요.',
    how: '엄지와 검지로 고리를 만들어 입 앞에 대요',
    voiceNames: ['fireball', '화둔', '호화구', 'goukakyuu'],
  },
  {
    // 우리 앱에서 새로 만든 기술(원작 없음)
    id: 'swell', key: '=', kind: 'attack', work: '손끝 술식', user: '',
    name: '너울파', hanja: '겹겹이 밀려드는 너울', chant: '너울파!',
    guide: '두 손목을 붙이고, 위 손은 손가락을 위로, 아래 손은 아래로 활짝 펴요.\n앞으로 쭉 내밀면 날아가요.',
    how: '손목을 붙이고 위아래로 활짝 벌려요',
    then: '앞으로 쭉 내밀어요!',
    voiceNames: ['swell', '너울파'],
  },
];

export const byId = Object.fromEntries(TECHNIQUES.map((t) => [t.id, t]));
export const byKey = Object.fromEntries(TECHNIQUES.map((t) => [t.key, t]));
