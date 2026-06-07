// Question Type Modules Loader
// Automatically loads all question type form modules in the correct order
// Load this file BEFORE question-type-modules.js

(function() {
  'use strict';

  // List of all question type form modules
  const QUESTION_TYPE_FORMS = [
    'choice-form.js',
    'multiple-form.js',
    'boolean-form.js',
    'fill-form.js',
    'fillkeotha-form.js',
    'sort-form.js',
    'sapxepcau-form.js',
    'essay-form.js',
    'upload-form.js',
    'ghepnoi-form.js',
    'ghephinh-form.js',
    'quantam-form.js',
    'binhchonsao-form.js',
    'peergrade-form.js',
    'rubric-form.js',
    'info-form.js',
    'masterinfor-form.js',
    'content-form.js',
    'master-form.js',
    'mastermedia-form.js',
    'mindmap-form.js',
    'htmlpage-form.js'
  ];

  // Detect base path
  function getBasePath() {
    const scripts = document.querySelectorAll('script[src*="question-types"]');
    for (const script of scripts) {
      const src = script.src || '';
      const match = src.match(/(.*)\/question-types\/load-all\.js/i);
      if (match) {
        return match[1] + '/question-types/';
      }
    }
    // Fallback paths
    if (document.querySelector('script[src^="/modules/"]')) {
      return '/modules/question-types/';
    }
    return 'modules/question-types/';
  }

  // Synchronous script loader (blocks until loaded)
  function loadScriptSync(url) {
    document.write('<script src="' + url + '"><\/script>');
  }

  // Async script loader with promise
  function loadScriptAsync(url) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = url;
      script.async = false; // Keep order
      script.onload = resolve;
      script.onerror = () => reject(new Error('Failed to load: ' + url));
      document.head.appendChild(script);
    });
  }

  // Check if we're in a context where document.write works
  const canUseDocWrite = (document.readyState === 'loading');
  const basePath = getBasePath();

  if (canUseDocWrite) {
    // Load synchronously during page parse
    QUESTION_TYPE_FORMS.forEach(file => {
      loadScriptSync(basePath + file);
    });
    
    console.log('[QuestionTypeForms] Loading ' + QUESTION_TYPE_FORMS.length + ' form modules synchronously');
  } else {
    // Already parsed - load async but in order
    console.log('[QuestionTypeForms] Loading ' + QUESTION_TYPE_FORMS.length + ' form modules asynchronously');
    
    (async function loadAll() {
      for (const file of QUESTION_TYPE_FORMS) {
        try {
          await loadScriptAsync(basePath + file);
        } catch (e) {
          console.warn('[QuestionTypeForms] Failed to load:', file, e);
        }
      }
      
      // Trigger re-registration if QuestionTypeModules already loaded
      if (window.QuestionTypeModules) {
        console.log('[QuestionTypeForms] Re-registering with QuestionTypeModules');
        
        // Re-register all loaded forms
        const formMappings = {
          'ChoiceForm': 'choice',
          'MultipleForm': 'multiple',
          'BooleanForm': 'boolean',
          'FillForm': 'fill',
          'FillKeoThaForm': 'fillkeotha',
          'SortForm': 'sort',
          'SapXepCauForm': 'sapxepcau',
          'EssayForm': 'essay',
          'UploadForm': 'upload',
          'GhepNoiForm': 'ghepnoi',
          'GhepHinhForm': 'ghephinh',
          'QuantamForm': 'quantam',
          'BinhChonSaoForm': 'binhchonsao',
          'PeergradeForm': 'peergrade',
          'RubricForm': 'rubric',
          'InfoForm': 'info',
          'MasterInforForm': 'masterinfor',
          'ContentForm': 'content',
          'MasterForm': 'master',
          'MasterMediaForm': 'mastermedia',
          'MindmapForm': 'mindmap',
          'HtmlpageForm': 'htmlpage'
        };
        
        Object.entries(formMappings).forEach(([formName, typeName]) => {
          if (window[formName] && typeof window.QuestionTypeModules.register === 'function') {
            try {
              window.QuestionTypeModules.register(typeName, window[formName]);
            } catch (e) {
              // Already registered - ignore
            }
          }
        });
      }
      
      // Dispatch event to notify completion
      try {
        window.dispatchEvent(new CustomEvent('questionTypeForms:loaded'));
      } catch (e) {
        window.dispatchEvent(new Event('questionTypeForms:loaded'));
      }
    })();
  }

  // Mark as loaded
  window.__questionTypeFormsLoaded = true;
})();
