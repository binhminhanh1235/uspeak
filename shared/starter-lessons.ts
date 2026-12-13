import { CORE_TOPICS, Lesson } from './schema';

const NOW = '2026-12-13T00:00:00.000Z';

export const STARTER_LESSONS: Lesson[] = [
  {
    id: 'lesson-01-building-myself',
    title: 'TED Talk: Truyền động lực',
    topic: 'ted',
    level: 'intermediate',
    tags: ['mindset', 'ted', 'growth', 'focus'],
    source: 'uSpeak Starter',
    version: 1,
    createdAt: NOW,
    updatedAt: NOW,
    sentences: [
      {
        id: 's1',
        en: "I don't have time to hate anyone.",
        vi: 'Mình không có thời gian để ghét bất kỳ ai.',
        media: {
          type: 'diagram',
          caption: 'Sơ đồ tư duy: Quản trị năng lượng cá nhân',
          diagram: {
            title: 'ENERGY ALLOCATION',
            subtitle: 'Where your daily attention goes',
            layout: 'mindmap',
            highlightIndex: 0,
            nodes: [
              { id: 'core', label: 'Limited Time', sublabel: '24h / ngày', icon: '⏳' },
              { id: 'n1', label: 'No Hate', sublabel: 'Bỏ qua tiêu cực', icon: '🛡️' },
              { id: 'n2', label: 'Deep Focus', sublabel: 'Việc quan trọng', icon: '🎯' },
              { id: 'n3', label: 'Self Growth', sublabel: 'Tiến bộ mỗi ngày', icon: '🌱' }
            ]
          }
        },
        tokens: [
          { text: "I don't have time", meaning: 'Mình không có thời gian', ipa: '/aɪ doʊnt hæv taɪm/', pos: 'phrase' },
          { text: 'to', meaning: 'để', ipa: '/tuː/', pos: 'prep' },
          { text: 'hate', meaning: 'ghét, thù ghét', ipa: '/heɪt/', pos: 'v' },
          { text: 'anyone.', meaning: 'bất kỳ ai', ipa: '/ˈen.i.wʌn/', pos: 'pron' }
        ]
      },
      {
        id: 's2',
        en: "I'm too focused on building myself.",
        vi: 'Mình quá tập trung vào việc phát triển bản thân.',
        media: {
          type: 'diagram',
          caption: 'Sơ đồ tư duy & hình ảnh minh họa bài học',
          diagram: {
            title: 'BUILDING MYSELF',
            subtitle: 'Personal growth workflow',
            layout: 'steps',
            highlightIndex: 1,
            nodes: [
              { id: 'step1', label: 'Self-Reflection', sublabel: 'Nhìn lại mình', icon: '🔍' },
              { id: 'step2', label: 'Focus & Discipline', sublabel: 'Tập trung & kỷ luật', icon: '🎯' },
              { id: 'step3', label: 'Personal Growth', sublabel: 'Phát triển bản thân', icon: '📈' }
            ]
          }
        },
        tokens: [
          { text: "I'm too", meaning: 'Mình quá', ipa: '/aɪm tuː/', pos: 'phrase' },
          { text: 'focused on', meaning: 'tập trung vào', ipa: '/ˈfoʊ.kəst ɒn/', pos: 'adj+prep' },
          { text: 'building myself.', meaning: 'tự phát triển bản thân', ipa: '/ˈbɪl.dɪŋ maɪˈself/', pos: 'v' }
        ]
      },
      {
        id: 's3',
        en: "I either care about you or I don't.",
        vi: 'Với mình, hoặc là mình quan tâm đến bạn, hoặc là không.',
        media: {
          type: 'diagram',
          caption: 'Ranh giới rõ ràng trong các mối quan hệ',
          diagram: {
            title: 'EMOTIONAL CLARITY',
            subtitle: 'Clear boundaries save energy',
            layout: 'compare',
            nodes: [
              { id: 'l1', label: 'Care Deeply', sublabel: 'Chân thành & hiện diện', icon: '💛', column: 'left' },
              { id: 'r1', label: 'Let Go Cleanly', sublabel: 'Không oán ghét, không dây dưa', icon: '🍃', column: 'right' }
            ]
          }
        },
        tokens: [
          { text: 'I either', meaning: 'Mình hoặc là', ipa: '/aɪ ˈiː.ðər/', pos: 'conj' },
          { text: 'care about', meaning: 'quan tâm đến', ipa: '/keər əˈbaʊt/', pos: 'v' },
          { text: 'you', meaning: 'bạn', ipa: '/juː/', pos: 'pron' },
          { text: "or I don't.", meaning: 'hoặc là không', ipa: '/ɔːr aɪ doʊnt/', pos: 'phrase' }
        ]
      },
      {
        id: 's4',
        en: 'Simple as that.',
        vi: 'Đơn giản vậy thôi.',
        media: null,
        tokens: [
          { text: 'Simple as that.', meaning: 'Đơn giản vậy thôi / Chỉ có thế', ipa: '/ˈsɪm.pəl æz ðæt/', pos: 'idiom' }
        ]
      },
      {
        id: 's5',
        en: 'Every hour spent comparing is an hour stolen from creating.',
        vi: 'Mỗi giờ bạn bỏ ra để so sánh là một giờ bị đánh cắp khỏi việc sáng tạo.',
        media: null,
        tokens: [
          { text: 'Every hour', meaning: 'Mỗi giờ', ipa: '/ˈev.ri ˈaʊ.ər/', pos: 'n' },
          { text: 'spent comparing', meaning: 'dành để so sánh', ipa: '/spent kəmˈpeər.ɪŋ/', pos: 'phrase' },
          { text: 'is an hour', meaning: 'là một giờ', ipa: '/ɪz æn ˈaʊ.ər/', pos: 'phrase' },
          { text: 'stolen from', meaning: 'bị lấy mất khỏi', ipa: '/ˈstoʊ.lən frʌm/', pos: 'v' },
          { text: 'creating.', meaning: 'việc tạo ra giá trị', ipa: '/kriˈeɪ.tɪŋ/', pos: 'n' }
        ]
      },
      {
        id: 's6',
        en: 'Protect your peace and keep showing up every single day.',
        vi: 'Hãy bảo vệ sự bình yên của bạn và tiếp tục xuất hiện đều đặn mỗi ngày.',
        media: {
          type: 'diagram',
          caption: 'Vòng lặp bền bỉ mỗi ngày',
          diagram: {
            title: 'DAILY CONSISTENCY',
            subtitle: 'Small steps compound over time',
            layout: 'cycle',
            highlightIndex: 0,
            nodes: [
              { id: 'c1', label: 'Protect Peace', sublabel: 'Giữ tâm trí tĩnh', icon: '🧘' },
              { id: 'c2', label: 'Show Up', sublabel: 'Làm đều mỗi ngày', icon: '🔥' },
              { id: 'c3', label: 'Compound', sublabel: 'Tích luỹ kết quả', icon: '🚀' }
            ]
          }
        },
        tokens: [
          { text: 'Protect your peace', meaning: 'Bảo vệ sự bình yên của bạn', ipa: '/prəˈtekt jʊr piːs/', pos: 'phrase' },
          { text: 'and', meaning: 'và', ipa: '/ænd/', pos: 'conj' },
          { text: 'keep showing up', meaning: 'tiếp tục kiên trì xuất hiện', ipa: '/kiːp ˈʃoʊ.ɪŋ ʌp/', pos: 'phrasal v' },
          { text: 'every single day.', meaning: 'mỗi một ngày', ipa: '/ˈev.ri ˈsɪŋ.ɡəl deɪ/', pos: 'adv' }
        ]
      }
    ]
  },
  {
    id: 'lesson-02-deep-work',
    title: 'Deep Work: Tập trung sâu',
    topic: 'mindset',
    level: 'intermediate',
    tags: ['productivity', 'focus', 'habits'],
    source: 'uSpeak Starter',
    version: 1,
    createdAt: NOW,
    updatedAt: NOW,
    sentences: [
      {
        id: 'dw1',
        en: 'Multitasking feels productive, yet it quietly fractures your attention.',
        vi: 'Làm nhiều việc cùng lúc tạo cảm giác năng suất, nhưng nó âm thầm làm vỡ vụn sự chú ý của bạn.',
        media: {
          type: 'diagram',
          caption: 'Chu trình khôi phục sự tập trung sâu',
          diagram: {
            title: 'DEEP WORK LOOP',
            subtitle: '90-minute distraction-free block',
            layout: 'cycle',
            highlightIndex: 1,
            nodes: [
              { id: 'dw-1', label: 'Clear Goal', sublabel: '1 mục tiêu duy nhất', icon: '📌' },
              { id: 'dw-2', label: '90m Sprint', sublabel: 'Tắt mọi thông báo', icon: '🔕' },
              { id: 'dw-3', label: 'True Rest', sublabel: 'Nghỉ ngơi phục hồi', icon: '☕' }
            ]
          }
        },
        tokens: [
          { text: 'Multitasking', meaning: 'Làm đa nhiệm / nhiều việc cùng lúc', ipa: '/ˌmʌl.tiˈtæs.kɪŋ/', pos: 'n' },
          { text: 'feels productive,', meaning: 'tạo cảm giác năng suất', ipa: '/fiːlz prəˈdʌk.tɪv/', pos: 'phrase' },
          { text: 'yet', meaning: 'nhưng mà', ipa: '/jet/', pos: 'conj' },
          { text: 'it quietly fractures', meaning: 'nó âm thầm làm rạn nứt', ipa: '/ɪt ˈkwaɪ.ət.li ˈfræk.tʃərz/', pos: 'phrase' },
          { text: 'your attention.', meaning: 'sự chú ý của bạn', ipa: '/jʊr əˈten.ʃən/', pos: 'n' }
        ]
      },
      {
        id: 'dw2',
        en: 'Every notification pulls your brain out of flow for twenty minutes.',
        vi: 'Mỗi thông báo kéo não bạn ra khỏi trạng thái tập trung suốt hai mươi phút.',
        media: null,
        tokens: [
          { text: 'Every notification', meaning: 'Mỗi thông báo', ipa: '/ˈev.ri ˌnoʊ.tɪ.fɪˈkeɪ.ʃən/', pos: 'n' },
          { text: 'pulls your brain', meaning: 'kéo não bạn', ipa: '/pʊlz jʊr breɪn/', pos: 'phrase' },
          { text: 'out of flow', meaning: 'ra khỏi trạng thái dòng chảy', ipa: '/aʊt ʌv floʊ/', pos: 'idiom' },
          { text: 'for twenty minutes.', meaning: 'trong hai mươi phút', ipa: '/fɔːr ˈtwen.ti ˈmɪn.ɪts/', pos: 'phrase' }
        ]
      },
      {
        id: 'dw3',
        en: 'Put your phone in another room and watch your output double.',
        vi: 'Hãy đặt điện thoại ở phòng khác và xem hiệu suất của bạn tăng gấp đôi.',
        media: null,
        tokens: [
          { text: 'Put your phone', meaning: 'Đặt điện thoại của bạn', ipa: '/pʊt jʊr foʊn/', pos: 'phrase' },
          { text: 'in another room', meaning: 'ở một phòng khác', ipa: '/ɪn əˈnʌð.ər ruːm/', pos: 'phrase' },
          { text: 'and watch', meaning: 'và chứng kiến', ipa: '/ænd wɑːtʃ/', pos: 'v' },
          { text: 'your output double.', meaning: 'hiệu suất của bạn tăng gấp đôi', ipa: '/jʊr ˈaʊt.pʊt ˈdʌb.əl/', pos: 'phrase' }
        ]
      },
      {
        id: 'dw4',
        en: 'Silence is not empty; it is full of answers.',
        vi: 'Sự tĩnh lặng không hề trống rỗng; nó chứa đầy những câu trả lời.',
        media: null,
        tokens: [
          { text: 'Silence', meaning: 'Sự tĩnh lặng', ipa: '/ˈsaɪ.ləns/', pos: 'n' },
          { text: 'is not empty;', meaning: 'không hề trống rỗng', ipa: '/ɪz nɑːt ˈemp.ti/', pos: 'phrase' },
          { text: 'it is full of', meaning: 'nó chứa đầy', ipa: '/ɪt ɪz fʊl ʌv/', pos: 'phrase' },
          { text: 'answers.', meaning: 'những câu trả lời', ipa: '/ˈæn.sərz/', pos: 'n' }
        ]
      }
    ]
  },
  {
    id: 'lesson-03-ai-agents',
    title: 'AI Agents trong Công việc',
    topic: 'tech',
    level: 'advanced',
    tags: ['ai', 'mcp', 'engineering', 'workflow'],
    source: 'uSpeak Starter',
    version: 1,
    createdAt: NOW,
    updatedAt: NOW,
    sentences: [
      {
        id: 'ai1',
        en: 'Modern AI agents do more than chat; they plan and execute real tasks.',
        vi: 'Các AI agent hiện đại làm được nhiều hơn việc trò chuyện; chúng lập kế hoạch và thực thi công việc thật.',
        media: {
          type: 'diagram',
          caption: 'Kiến trúc vận hành của một AI Agent',
          diagram: {
            title: 'AI AGENT LOOP',
            subtitle: 'Autonomous execution via MCP',
            layout: 'steps',
            highlightIndex: 2,
            nodes: [
              { id: 'a1', label: 'User Goal', sublabel: 'Mục tiêu rõ ràng', icon: '💡' },
              { id: 'a2', label: 'Plan Steps', sublabel: 'Chia nhỏ tác vụ', icon: '🗺️' },
              { id: 'a3', label: 'MCP Tools', sublabel: 'Gọi API / Lưu DB', icon: '🛠️' },
              { id: 'a4', label: 'Verify', sublabel: 'Kiểm chứng kết quả', icon: '✅' }
            ]
          }
        },
        tokens: [
          { text: 'Modern AI agents', meaning: 'Các AI agent hiện đại', ipa: '/ˈmɑː.dərn eɪˈaɪ ˈeɪ.dʒənts/', pos: 'n' },
          { text: 'do more than chat;', meaning: 'làm nhiều hơn chỉ trò chuyện', ipa: '/duː mɔːr ðæn tʃæt/', pos: 'phrase' },
          { text: 'they plan and execute', meaning: 'chúng lập kế hoạch và thực thi', ipa: '/ðeɪ plæn ænd ˈek.sɪ.kjuːt/', pos: 'v' },
          { text: 'real tasks.', meaning: 'những tác vụ thực tế', ipa: '/rɪəl tæsks/', pos: 'n' }
        ]
      },
      {
        id: 'ai2',
        en: 'With a clean MCP interface, an agent can create lessons in seconds.',
        vi: 'Với một giao diện MCP gọn gàng, agent có thể tạo bài học chỉ trong vài giây.',
        media: null,
        tokens: [
          { text: 'With a clean', meaning: 'Với một ... gọn gàng', ipa: '/wɪð ə kliːn/', pos: 'prep' },
          { text: 'MCP interface,', meaning: 'giao diện chuẩn MCP', ipa: '/em siː piː ˈɪn.tər.feɪs/', pos: 'n' },
          { text: 'an agent can', meaning: 'một agent có thể', ipa: '/æn ˈeɪ.dʒənt kæn/', pos: 'phrase' },
          { text: 'create lessons', meaning: 'tạo các bài học', ipa: '/kriˈeɪt ˈles.ənz/', pos: 'v' },
          { text: 'in seconds.', meaning: 'chỉ trong vài giây', ipa: '/ɪn ˈsek.əndz/', pos: 'adv' }
        ]
      },
      {
        id: 'ai3',
        en: 'Always validate structured output before saving it to production.',
        vi: 'Luôn kiểm tra tính hợp lệ của dữ liệu có cấu trúc trước khi lưu lên hệ thống chính.',
        media: {
          type: 'diagram',
          caption: 'So sánh Prompt thường và MCP có Schema',
          diagram: {
            title: 'RAW TEXT vs STRUCTURED MCP',
            subtitle: 'Why schema validation matters',
            layout: 'compare',
            nodes: [
              { id: 'raw', label: 'Raw Chat Text', sublabel: 'Dễ sai định dạng, khó lưu', icon: '📄', column: 'left' },
              { id: 'mcp', label: 'Validated MCP', sublabel: 'Chuẩn JSON, lưu 1 chạm', icon: '⚡', column: 'right' }
            ]
          }
        },
        tokens: [
          { text: 'Always validate', meaning: 'Luôn kiểm tra hợp lệ', ipa: '/ˈɔːl.weɪz ˈvæl.ɪ.deɪt/', pos: 'v' },
          { text: 'structured output', meaning: 'đầu ra có cấu trúc', ipa: '/ˈstrʌk.tʃərd ˈaʊt.pʊt/', pos: 'n' },
          { text: 'before saving it', meaning: 'trước khi lưu nó', ipa: '/bɪˈfɔːr ˈseɪ.vɪŋ ɪt/', pos: 'phrase' },
          { text: 'to production.', meaning: 'lên môi trường chính', ipa: '/tuː prəˈdʌk.ʃən/', pos: 'n' }
        ]
      }
    ]
  },
  {
    id: 'lesson-04-coffee-smalltalk',
    title: 'Giao tiếp Quán Cà phê Tự nhiên',
    topic: 'daily',
    level: 'beginner',
    tags: ['daily', 'speaking', 'coffee', 'no-media'],
    source: 'uSpeak Starter',
    version: 1,
    createdAt: NOW,
    updatedAt: NOW,
    sentences: [
      {
        id: 'cf1',
        en: 'Hey, could I grab an iced oat latte to go?',
        vi: 'Chào bạn, cho mình lấy một ly latte sữa yến mạch đá mang đi nhé?',
        media: null,
        tokens: [
          { text: 'Hey,', meaning: 'Chào bạn', ipa: '/heɪ/', pos: 'interj' },
          { text: 'could I grab', meaning: 'cho mình lấy (lịch sự, tự nhiên)', ipa: '/kʊd aɪ ɡræb/', pos: 'phrase' },
          { text: 'an iced oat latte', meaning: 'một ly latte sữa yến mạch đá', ipa: '/æn aɪst oʊt ˈlɑː.teɪ/', pos: 'n' },
          { text: 'to go?', meaning: 'mang đi', ipa: '/tuː ɡoʊ/', pos: 'phrase' }
        ]
      },
      {
        id: 'cf2',
        en: 'Sure thing! Would you like that lightly sweetened?',
        vi: 'Được ngay ạ! Bạn có muốn pha ít ngọt một chút không?',
        media: null,
        tokens: [
          { text: 'Sure thing!', meaning: 'Chắc chắn rồi / Được ngay', ipa: '/ʃʊr θɪŋ/', pos: 'idiom' },
          { text: 'Would you like', meaning: 'Bạn có muốn', ipa: '/wʊd juː laɪk/', pos: 'phrase' },
          { text: 'that', meaning: 'ly đó / nó', ipa: '/ðæt/', pos: 'pron' },
          { text: 'lightly sweetened?', meaning: 'ngọt nhẹ / ít đường', ipa: '/ˈlaɪt.li ˈswiː.tənd/', pos: 'adj' }
        ]
      },
      {
        id: 'cf3',
        en: 'Yes, just half sweet is perfect for me.',
        vi: 'Có, chỉ cần nửa đường là vừa đẹp với mình rồi.',
        media: null,
        tokens: [
          { text: 'Yes, just', meaning: 'Vâng, chỉ cần', ipa: '/jes dʒʌst/', pos: 'phrase' },
          { text: 'half sweet', meaning: 'nửa độ ngọt / 50% đường', ipa: '/hæf swiːt/', pos: 'phrase' },
          { text: 'is perfect for me.', meaning: 'là vừa hoàn hảo với mình', ipa: '/ɪz ˈpɜːr.fɪkt fɔːr miː/', pos: 'phrase' }
        ]
      },
      {
        id: 'cf4',
        en: 'No rush at all, take your time.',
        vi: 'Không vội chút nào đâu, bạn cứ từ từ làm nhé.',
        media: null,
        tokens: [
          { text: 'No rush at all,', meaning: 'Không vội chút nào', ipa: '/noʊ rʌʃ æt ɔːl/', pos: 'idiom' },
          { text: 'take your time.', meaning: 'cứ từ từ, đừng vội', ipa: '/teɪk jʊr taɪm/', pos: 'idiom' }
        ]
      }
    ]
  },
  {
    id: 'lesson-05-clear-feedback',
    title: 'Góp ý Hiệu quả tại Nơi làm việc',
    topic: 'business',
    level: 'intermediate',
    tags: ['work', 'communication', 'leadership'],
    source: 'uSpeak Starter',
    version: 1,
    createdAt: NOW,
    updatedAt: NOW,
    sentences: [
      {
        id: 'fb1',
        en: 'Great feedback focuses on the behavior, not the person.',
        vi: 'Góp ý chất lượng tập trung vào hành vi cụ thể, chứ không công kích con người.',
        media: {
          type: 'diagram',
          caption: 'Khác biệt giữa Chê chung chung và Góp ý xây dựng',
          diagram: {
            title: 'FEEDBACK QUALITY',
            subtitle: 'How to help teammates grow fast',
            layout: 'compare',
            nodes: [
              { id: 'vague', label: 'Vague Critique', sublabel: '"Slide này nhìn rối quá"', icon: '⚠️', column: 'left' },
              { id: 'action', label: 'Actionable', sublabel: '"Tách biểu đồ ra 2 trang sẽ rõ hơn"', icon: '✨', column: 'right' }
            ]
          }
        },
        tokens: [
          { text: 'Great feedback', meaning: 'Lời góp ý chất lượng', ipa: '/ɡreɪt ˈfiːd.bæk/', pos: 'n' },
          { text: 'focuses on', meaning: 'tập trung vào', ipa: '/ˈfoʊ.kəs.ɪz ɒn/', pos: 'v' },
          { text: 'the behavior,', meaning: 'hành vi / cách làm', ipa: '/ðə bɪˈheɪ.vjər/', pos: 'n' },
          { text: 'not the person.', meaning: 'không phải cá nhân người đó', ipa: '/nɑːt ðə ˈpɜːr.sən/', pos: 'phrase' }
        ]
      },
      {
        id: 'fb2',
        en: 'I really appreciated how clearly you framed the customer problem.',
        vi: 'Mình rất đánh giá cao cách bạn đặt vấn đề của khách hàng thật rõ ràng.',
        media: null,
        tokens: [
          { text: 'I', meaning: 'Mình', ipa: '/aɪ/', pos: 'pron' },
          { text: 'really appreciated', meaning: 'rất trân trọng / đánh giá cao', ipa: '/ˈrɪə.li əˈpriː.ʃi.eɪ.tɪd/', pos: 'v' },
          { text: 'how clearly', meaning: 'cách ... rõ ràng đến thế nào', ipa: '/haʊ ˈklɪr.li/', pos: 'adv' },
          { text: 'you framed', meaning: 'bạn đóng khung / trình bày', ipa: '/juː freɪmd/', pos: 'v' },
          { text: 'the customer problem.', meaning: 'vấn đề của khách hàng', ipa: '/ðə ˈkʌs.tə.mər ˈprɑː.bləm/', pos: 'n' }
        ]
      },
      {
        id: 'fb3',
        en: 'One small tweak: could we lead with the key metric on slide one?',
        vi: 'Một chỉnh sửa nhỏ nhé: mình có thể đưa chỉ số quan trọng nhất lên ngay trang đầu không?',
        media: null,
        tokens: [
          { text: 'One small tweak:', meaning: 'Một chỉnh sửa nhỏ', ipa: '/wʌn smɔːl twiːk/', pos: 'n' },
          { text: 'could we', meaning: 'chúng ta có thể', ipa: '/kʊd wiː/', pos: 'phrase' },
          { text: 'lead with', meaning: 'mở đầu bằng', ipa: '/liːd wɪð/', pos: 'phrasal v' },
          { text: 'the key metric', meaning: 'chỉ số cốt lõi', ipa: '/ðə kiː ˈmet.rɪk/', pos: 'n' },
          { text: 'on slide one?', meaning: 'ở trang đầu tiên không?', ipa: '/ɒn slaɪd wʌn/', pos: 'phrase' }
        ]
      }
    ]
  },
  {
    id: 'lesson-06-airport-travel',
    title: 'Tự tin Giao tiếp tại Sân bay',
    topic: 'travel',
    level: 'beginner',
    tags: ['travel', 'airport', 'practical'],
    source: 'uSpeak Starter',
    version: 1,
    createdAt: NOW,
    updatedAt: NOW,
    sentences: [
      {
        id: 'tr1',
        en: 'Excuse me, could you point me toward the international departures gate?',
        vi: 'Xin lỗi, bạn có thể chỉ giúp mình hướng ra cổng khởi hành quốc tế được không?',
        media: {
          type: 'diagram',
          caption: 'Quy trình 3 bước làm thủ tục tại sân bay',
          diagram: {
            title: 'AIRPORT FLOW',
            subtitle: 'Smooth departure checklist',
            layout: 'steps',
            highlightIndex: 0,
            nodes: [
              { id: 't1', label: 'Check-in', sublabel: 'Ký gửi & lấy vé', icon: '🧳' },
              { id: 't2', label: 'Security', sublabel: 'Soi chiếu an ninh', icon: '🛂' },
              { id: 't3', label: 'Boarding Gate', sublabel: 'Ra cửa lên máy bay', icon: '🛫' }
            ]
          }
        },
        tokens: [
          { text: 'Excuse me,', meaning: 'Xin lỗi (lịch sự mở lời)', ipa: '/ɪkˈskjuːz miː/', pos: 'phrase' },
          { text: 'could you', meaning: 'bạn có thể', ipa: '/kʊd juː/', pos: 'phrase' },
          { text: 'point me toward', meaning: 'chỉ giúp mình về hướng', ipa: '/pɔɪnt miː təˈwɔːrd/', pos: 'phrase' },
          { text: 'the international', meaning: 'quốc tế', ipa: '/ði ˌɪn.tərˈnæʃ.ən.əl/', pos: 'adj' },
          { text: 'departures gate?', meaning: 'cổng khởi hành', ipa: '/dɪˈpɑːr.tʃərz ɡeɪt/', pos: 'n' }
        ]
      },
      {
        id: 'tr2',
        en: 'Is it possible to get a window seat near the front of the cabin?',
        vi: 'Có thể cho mình xin một ghế cạnh cửa sổ ở gần đầu khoang được không?',
        media: null,
        tokens: [
          { text: 'Is it possible to', meaning: 'Có khả thi / được không nếu', ipa: '/ɪz ɪt ˈpɑː.sə.bəl tuː/', pos: 'phrase' },
          { text: 'get', meaning: 'nhận / lấy được', ipa: '/ɡet/', pos: 'v' },
          { text: 'a window seat', meaning: 'ghế cạnh cửa sổ', ipa: '/ə ˈwɪn.doʊ siːt/', pos: 'n' },
          { text: 'near the front', meaning: 'ở gần phía trước', ipa: '/nɪr ðə frʌnt/', pos: 'phrase' },
          { text: 'of the cabin?', meaning: 'của khoang máy bay không?', ipa: '/ʌv ðə ˈkæb.ɪn/', pos: 'phrase' }
        ]
      },
      {
        id: 'tr3',
        en: 'My connecting flight leaves in forty minutes—where is the fast-track lane?',
        vi: 'Chuyến bay nối chuyến của mình cất cánh sau bốn mươi phút nữa — làn ưu tiên ở đâu ạ?',
        media: null,
        tokens: [
          { text: 'My', meaning: 'Của mình', ipa: '/maɪ/', pos: 'pron' },
          { text: 'connecting flight', meaning: 'chuyến bay nối chuyến', ipa: '/kəˈnek.tɪŋ flaɪt/', pos: 'n' },
          { text: 'leaves in', meaning: 'cất cánh trong vòng', ipa: '/liːvz ɪn/', pos: 'phrasal v' },
          { text: 'forty minutes—where is the', meaning: 'bốn mươi phút nữa — ... ở đâu ạ?', ipa: '/ˈfɔːr.ti ˈmɪn.ɪts wer ɪz ðə/', pos: 'phrase' },
          { text: 'fast-track lane?', meaning: 'làn đi nhanh / ưu tiên', ipa: '/fæst træk leɪn/', pos: 'n' }
        ]
      }
    ]
  }
];

export function getLessonSpec() {
  return {
    appName: 'uSpeak',
    version: '1.0.0',
    description:
      'Bilingual listening, reading & shadowing PWA. Lessons consist of natural spoken English sentences paired with idiomatic Vietnamese translations, collocation tokens (with IPA), and optional visual media (structured diagrams, SVG, or images).',
    coreTopics: CORE_TOPICS,
    levels: ['beginner', 'intermediate', 'advanced'],
    diagramLayouts: {
      steps: '2-5 sequential stages (e.g. Self-Reflection -> Focus -> Growth)',
      mindmap: '1 central core node (index 0) + 2-5 radiating idea nodes',
      compare: '2-6 nodes split across column: "left" vs column: "right"',
      cycle: '3-4 recurring loop stages'
    },
    rules: [
      'id must be kebab-case slug (2-80 chars), e.g. "ted-atomic-habits-01".',
      'Each lesson should have 3 to 15 natural spoken sentences (max 60).',
      'Tokenize into meaningful collocations/phrasal verbs (e.g. "focused on", "care about") rather than blind word-by-word splitting when possible.',
      'Include IPA and Vietnamese contextual meaning for each token.',
      'Attach structured diagram JSON on key conceptual sentences; set media: null on pure dialogue sentences so the Dynamic Media Area collapses smoothly to 0px.'
    ],
    sampleLesson: STARTER_LESSONS[0]
  };
}
