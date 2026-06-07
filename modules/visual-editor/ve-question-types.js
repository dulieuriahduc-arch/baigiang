/**
 * Visual Editor - Question Types Registry
 * Danh sách các loại câu hỏi/slide được hỗ trợ
 */
(function() {
  'use strict';

  const questionTypes = [
    { value: 'choice', label: 'Trắc nghiệm' },
    { value: 'multiple', label: 'Nhiều đáp án' },
    { value: 'boolean', label: 'Đúng/Sai' },
    { value: 'fill', label: 'Điền từ' },
    { value: 'fillkeotha', label: 'Điền từ (kéo thả)' },
    { value: 'sort', label: 'Sắp xếp' },
    { value: 'sapxepcau', label: 'Sắp xếp câu' },
    { value: 'ghepnoi', label: 'Ghép nối' },
    { value: 'quantam', label: 'Wordcloud' },
    { value: 'binhchonsao', label: 'Bình chọn sao' },
    { value: 'essay', label: 'Tự luận' },
    { value: 'upload', label: 'Nộp file' },
    { value: 'peergrade', label: 'Chấm điểm (Peer)' },
    { value: 'rubric', label: 'Chấm điểm (Tiêu chí)' },
    { value: 'mindmap', label: 'Bản đồ tư duy' },
    { value: 'info', label: 'Slide trình chiếu' },
    { value: 'masterinfor', label: 'Slide master infor' },
    { value: 'mastermedia', label: 'Master Media' },
    { value: 'master', label: 'Master trò chơi' }
  ];

  function getQuestionTypesForSelect() {
    // Dropdown chỉ hiện các loại slide chính. Câu hỏi thêm qua popup "Chèn câu hỏi".
    const allowed = new Set(['info', 'mastermedia', 'master']);
    const cur = String(currentType || '');
    return questionTypes.filter(t => allowed.has(t.value) || (cur && t.value === cur));
  }

  function getQuestionTypeLabel(value) {
    const found = questionTypes.find(t => t.value === value);
    return found ? found.label : value;
  }

  function isValidQuestionType(value) {
    return questionTypes.some(t => t.value === value);
  }

  // Export
  window.VE_QuestionTypes = {
    questionTypes,
    getQuestionTypesForSelect,
    getQuestionTypeLabel,
    isValidQuestionType
  };
})();
