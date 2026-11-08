/**
 * 대구광역시 보건환경연구원 약품화학과 - 위수탁계약서 자동 생성 및 관리 시스템
 * 기관 담당자(관리자) 포털 비즈니스 로직 (admin.js)
 * - 의약품(MED) / 화장품(COS) 2종 계약서 양식 개별 업로드 및 편집 지원
 * - 대표자/업소명 등 동일 항목 다중(N회) 맵핑 추가·복제·삭제 지원
 * - 담당자 수기 직접 입력(customText) 마커 무제한 추가 및 실시간 타이핑 지원
 * - 모든 마커(도장 및 텍스트/수기입력) 마우스 드래그 위치 이동 및 크기(폭·높이·글자크기) 조절 지원
 * - 디지털 간인: 기관장 관인(위)과 민원인 도장(아래) 상·하 병렬 배치
 */

(function () {
  'use strict';

  if (window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }

  const SESSION_DURATION = 30 * 60;
  let sessionRemaining = SESSION_DURATION;
  let sessionInterval = null;
  let currentReviewAppId = null;
  let currentVerifyCopyType = 'GAP';
  let isCanvasLivePreviewMode = false;
  let activeEditType = 'MED'; // 'MED' (의약품) or 'COS' (화장품)
  let activeSelectedMarkerId = null;
  const loadedPdfDocs = { MED: null, COS: null };

  const SAMPLE_APPLICANT_SEAL = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><circle cx="40" cy="40" r="35" fill="none" stroke="%23dc2626" stroke-width="4"/><text x="40" y="34" font-size="14" font-weight="bold" fill="%23dc2626" text-anchor="middle" font-family="sans-serif">김대구</text><text x="40" y="54" font-size="13" font-weight="bold" fill="%23dc2626" text-anchor="middle" font-family="sans-serif">인(印)</text></svg>';

  // 필드 종류별 메타 정의 (다중 추가 팔레트용)
  const FIELD_CATALOG = {
    companyName: {
      baseName: '상호명(업소명)',
      type: 'text',
      icon: '🟢',
      borderColor: '#059669',
      bgColor: 'rgba(209,250,229,0.88)',
      textColor: '#065f46',
      sampleText: '(주)대구팜바이오',
      defaultW: 185,
      defaultH: 26,
      defaultFs: 13
    },
    repName: {
      baseName: '대표자 성명',
      type: 'text',
      icon: '🟡',
      borderColor: '#d97706',
      bgColor: 'rgba(254,243,199,0.9)',
      textColor: '#92400e',
      sampleText: '김대구',
      defaultW: 130,
      defaultH: 26,
      defaultFs: 13
    },
    bizRegNumber: {
      baseName: '사업자등록번호',
      type: 'text',
      icon: '🟣',
      borderColor: '#7c3aed',
      bgColor: 'rgba(237,233,254,0.88)',
      textColor: '#5b21b6',
      sampleText: '502-81-12345',
      defaultW: 165,
      defaultH: 26,
      defaultFs: 13
    },
    fullAddress: {
      baseName: '사업장 소재지 주소',
      type: 'text',
      icon: '🟠',
      borderColor: '#ea580c',
      bgColor: 'rgba(255,237,213,0.9)',
      textColor: '#9a3412',
      sampleText: '대구광역시 수성구 고모로 136',
      defaultW: 210,
      defaultH: 26,
      defaultFs: 11.5
    },
    phoneNumber: {
      baseName: '연락처(전화/핸드폰)',
      type: 'text',
      icon: '🩵',
      borderColor: '#0284c7',
      bgColor: 'rgba(224,242,254,0.9)',
      textColor: '#0369a1',
      sampleText: '010-1234-5678',
      defaultW: 180,
      defaultH: 26,
      defaultFs: 12
    },
    contractPeriod: {
      baseName: '계약 유효기간(1년)',
      type: 'text',
      icon: '🟤',
      borderColor: '#0891b2',
      bgColor: 'rgba(207,250,254,0.9)',
      textColor: '#155e75',
      sampleText: '2026.11.07 ~ 2027.11.06 (1년간)',
      defaultW: 250,
      defaultH: 26,
      defaultFs: 13
    },
    contractDate: {
      baseName: '계약 체결일자',
      type: 'text',
      icon: '⚫',
      borderColor: '#475569',
      bgColor: 'rgba(241,245,249,0.92)',
      textColor: '#1e293b',
      sampleText: '2026년 11월 7일',
      defaultW: 160,
      defaultH: 28,
      defaultFs: 15
    },
    directorSeal: {
      baseName: '기관장 관인(직인)',
      type: 'seal',
      icon: '🔴',
      borderColor: '#dc2626',
      bgColor: 'rgba(254,226,226,0.58)',
      textColor: '#b91c1c',
      sampleText: '기관장 관인',
      defaultW: 72,
      defaultH: 72,
      defaultFs: 11
    },
    applicantSeal: {
      baseName: '민원인(대표자) 도장',
      type: 'seal',
      icon: '🔵',
      borderColor: '#2563eb',
      bgColor: 'rgba(219,234,254,0.65)',
      textColor: '#1d4ed8',
      sampleText: '민원인 도장',
      defaultW: 64,
      defaultH: 64,
      defaultFs: 11
    },
    customText: {
      baseName: '수기 직접 입력',
      type: 'custom',
      icon: '✏️',
      borderColor: '#be185d',
      bgColor: 'rgba(252,231,243,0.92)',
      textColor: '#9d174d',
      sampleText: '직접 입력 문구',
      defaultW: 170,
      defaultH: 26,
      defaultFs: 13
    }
  };

  document.addEventListener('DOMContentLoaded', function () {
    checkInitialSession();
    initAdminLoginForm();
    initPasswordChangeForm();
    initNavigationTabs();
    initSealAndTemplateSettings();
  });

  // -------------------------------------------------------------
  // 1. 인증 및 세션 검사
  // -------------------------------------------------------------
  function checkInitialSession() {
    const isLoggedIn = sessionStorage.getItem('dghe_admin_logged_in') === 'true';
    const loginSection = document.getElementById('loginSection');
    const dashboardSection = document.getElementById('dashboardSection');

    if (isLoggedIn) {
      if (loginSection) loginSection.classList.add('d-none');
      if (dashboardSection) dashboardSection.classList.remove('d-none');
      startSessionTimer();
      renderDashboard();
    } else {
      if (loginSection) loginSection.classList.remove('d-none');
      if (dashboardSection) dashboardSection.classList.add('d-none');
    }
  }

  function initAdminLoginForm() {
    const form = document.getElementById('adminLoginForm');
    const alertBox = document.getElementById('loginAlertBox');
    if (!form) return;

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      const user = document.getElementById('adminUsername').value.trim();
      const pass = document.getElementById('adminPassword').value;
      alertBox.classList.add('d-none');

      const result = await window.DGHEStorage.verifyAdminLogin(user, pass);
      if (result.success) {
        sessionStorage.setItem('dghe_admin_logged_in', 'true');
        sessionStorage.setItem('dghe_admin_user', user);

        document.getElementById('loginSection').classList.add('d-none');
        document.getElementById('dashboardSection').classList.remove('d-none');

        startSessionTimer();
        renderDashboard();

        if (result.isFirstLogin) {
          openFirstLoginPasswordModal();
        }
      } else {
        alertBox.textContent = result.message;
        alertBox.classList.remove('d-none');
      }
    });
  }

  window.handleAdminLogout = function () {
    clearInterval(sessionInterval);
    sessionStorage.removeItem('dghe_admin_logged_in');
    sessionStorage.removeItem('dghe_admin_user');
    window.location.reload();
  };

  // -------------------------------------------------------------
  // 2. 세션 타이머
  // -------------------------------------------------------------
  function startSessionTimer() {
    sessionRemaining = SESSION_DURATION;
    clearInterval(sessionInterval);

    sessionInterval = setInterval(function () {
      sessionRemaining--;
      const minutes = Math.floor(sessionRemaining / 60);
      const seconds = sessionRemaining % 60;
      const display = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

      const timerDisplay = document.getElementById('sessionTimerDisplay');
      if (timerDisplay) timerDisplay.textContent = display;

      if (sessionRemaining === 60) openSessionWarningModal();

      if (sessionRemaining <= 0) {
        clearInterval(sessionInterval);
        alert('보안을 위해 30분간 조작이 없어 세션이 자동 만료되었습니다. 다시 로그인해주세요.');
        handleAdminLogout();
      }
    }, 1000);
  }

  window.extendAdminSession = function () {
    sessionRemaining = SESSION_DURATION;
    const modal = document.getElementById('sessionWarningModal');
    if (modal) modal.classList.add('d-none');
    showAdminToast('관리자 세션이 30분 연장되었습니다.', 'success');
  };

  function openSessionWarningModal() {
    const modal = document.getElementById('sessionWarningModal');
    if (modal) modal.classList.remove('d-none');
  }

  // -------------------------------------------------------------
  // 3. 비밀번호 변경
  // -------------------------------------------------------------
  function initPasswordChangeForm() {
    const form = document.getElementById('pwChangeForm');
    const msgBox = document.getElementById('pwChangeMsgBox');
    if (!form) return;

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      const curPw = document.getElementById('curPassword').value;
      const newPw = document.getElementById('newPassword').value;
      const confirmPw = document.getElementById('newPasswordConfirm').value;

      if (newPw !== confirmPw) {
        msgBox.textContent = '새 비밀번호와 확인 비밀번호가 일치하지 않습니다.';
        msgBox.style.color = '#dc2626';
        return;
      }

      const res = await window.DGHEStorage.changeAdminPassword(curPw, newPw);
      if (res.success) {
        msgBox.textContent = res.message;
        msgBox.style.color = '#15803d';
        setTimeout(() => {
          closePasswordModal();
          form.reset();
          msgBox.textContent = '';
        }, 1200);
      } else {
        msgBox.textContent = res.message;
        msgBox.style.color = '#dc2626';
      }
    });
  }

  function openFirstLoginPasswordModal() {
    const modal = document.getElementById('passwordChangeModal');
    const headerTitle = document.getElementById('pwModalTitle');
    if (headerTitle) headerTitle.textContent = '🔒 [필수] 초기 비밀번호 변경 안내';
    const notice = document.getElementById('firstLoginNotice');
    if (notice) notice.classList.remove('d-none');
    if (modal) modal.classList.remove('d-none');
  }

  window.openPasswordModal = function () {
    const modal = document.getElementById('passwordChangeModal');
    const headerTitle = document.getElementById('pwModalTitle');
    if (headerTitle) headerTitle.textContent = '관리자 비밀번호 변경';
    const notice = document.getElementById('firstLoginNotice');
    if (notice) notice.classList.add('d-none');
    if (modal) modal.classList.remove('d-none');
  };

  window.closePasswordModal = function () {
    const modal = document.getElementById('passwordChangeModal');
    if (modal) modal.classList.add('d-none');
  };

  // -------------------------------------------------------------
  // 4. 네비게이션 탭
  // -------------------------------------------------------------
  function initNavigationTabs() {
    const navItems = document.querySelectorAll('.admin-nav-item');
    navItems.forEach(item => {
      item.addEventListener('click', function () {
        navItems.forEach(n => n.classList.remove('active'));
        this.classList.add('active');

        const target = this.getAttribute('data-tab');
        document.querySelectorAll('.admin-tab-content').forEach(c => c.classList.add('d-none'));
        const activeContent = document.getElementById(target);
        if (activeContent) activeContent.classList.remove('d-none');

        if (target === 'tabApplications') renderDashboard();
        if (target === 'tabAuditLogs') renderAuditLogs();
        if (target === 'tabSettings') loadTemplateAndMappingSettings();
      });
    });

    const filterStatus = document.getElementById('filterStatus');
    const filterType = document.getElementById('filterType');
    const searchKeyword = document.getElementById('searchKeyword');

    [filterStatus, filterType, searchKeyword].forEach(el => {
      if (el) {
        el.addEventListener('change', renderDashboard);
        el.addEventListener('input', renderDashboard);
      }
    });
  }

  // -------------------------------------------------------------
  // 5. 대시보드 및 계약 신청 목록 렌더링
  // -------------------------------------------------------------
  function renderDashboard() {
    const apps = window.DGHEStorage.getApplications();

    const elTotal = document.getElementById('statTotal');
    const elPending = document.getElementById('statPending');
    const elApproved = document.getElementById('statApproved');
    const elRejected = document.getElementById('statRejected');

    if (elTotal) elTotal.textContent = apps.length;
    if (elPending) elPending.textContent = apps.filter(a => a.status === 'PENDING').length;
    if (elApproved) elApproved.textContent = apps.filter(a => a.status === 'APPROVED').length;
    if (elRejected) elRejected.textContent = apps.filter(a => a.status === 'REJECTED').length;

    const statusVal = document.getElementById('filterStatus') ? document.getElementById('filterStatus').value : 'ALL';
    const typeVal = document.getElementById('filterType') ? document.getElementById('filterType').value : 'ALL';
    const keyword = document.getElementById('searchKeyword') ? document.getElementById('searchKeyword').value.trim().toLowerCase() : '';

    const filtered = apps.filter(a => {
      if (statusVal !== 'ALL' && a.status !== statusVal) return false;
      if (typeVal !== 'ALL' && a.contractType !== typeVal) return false;
      if (keyword) {
        const text = `${a.companyName || ''} ${a.repName || ''} ${a.bizRegNumber || ''}`.toLowerCase();
        if (!text.includes(keyword)) return false;
      }
      return true;
    });

    const tbody = document.getElementById('appsTableBody');
    if (!tbody) return;

    if (filtered.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8" style="text-align:center; padding:30px; color:#94a3b8;">
            신청 내역이 없습니다.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = filtered.map((a, idx) => {
      let badge = '';
      if (a.status === 'PENDING') badge = '<span class="badge badge-pending">심사대기</span>';
      else if (a.status === 'APPROVED') badge = '<span class="badge badge-approved">승인완료</span>';
      else if (a.status === 'REJECTED') badge = '<span class="badge badge-rejected">반려됨</span>';

      const typeLabel = a.contractType === 'MED'
        ? '<span style="color:#1d4ed8; font-weight:bold;">💊 의약품</span>'
        : '<span style="color:#0f766e; font-weight:bold;">💄 화장품</span>';
      const submittedDate = a.submittedAt ? new Date(a.submittedAt).toLocaleDateString('ko-KR') : '-';

      return `
        <tr>
          <td>${idx + 1}</td>
          <td>${typeLabel}</td>
          <td><strong>${escapeHtml(a.companyName)}</strong></td>
          <td>${escapeHtml(a.repName)}</td>
          <td>${a.bizRegNumber}</td>
          <td>${submittedDate}</td>
          <td>${badge}</td>
          <td>
            <button class="btn btn-outline" style="padding:4px 10px; font-size:13px;" onclick="openReviewModal('${a.id}')">
              통합 검증 🔍
            </button>
          </td>
        </tr>
      `;
    }).join('');
  }

  // -------------------------------------------------------------
  // 6. 통합 서류 뷰어(교차 검증) 및 승인/반려 모달
  // -------------------------------------------------------------
  window.openReviewModal = function (appId) {
    const app = window.DGHEStorage.getApplicationById(appId);
    if (!app) return;

    currentReviewAppId = appId;
    const modal = document.getElementById('reviewModal');

    const typeEl = document.getElementById('reviewContractType');
    if (typeEl) {
      typeEl.innerHTML = app.contractType === 'COS'
        ? '<span style="color:#0f766e;">💄 화장품 위수탁계약</span>'
        : '<span style="color:#154687;">💊 의약품 위수탁계약</span>';
    }
    document.getElementById('reviewCompanyName').textContent = app.companyName;
    document.getElementById('reviewRepName').textContent = app.repName;
    document.getElementById('reviewBizNumber').textContent = app.bizRegNumber;
    document.getElementById('reviewPhone').textContent = `${app.phoneMobile} (사무실: ${app.phoneOffice || '-'})`;
    document.getElementById('reviewAddress').textContent = app.fullAddress;
    document.getElementById('reviewContractPeriod').textContent = `${app.contractStartDate} ~ ${app.contractEndDate} (1년)`;

    const btnApprove = document.getElementById('btnApproveApp');
    const btnReject = document.getElementById('btnRejectApp');
    const btnDownloadFinal = document.getElementById('btnDownloadFinalFromAdmin');
    const verifyBox = document.getElementById('adminApprovalVerifyBox');
    const chkReviewConfirm = document.getElementById('chkAdminReviewConfirm');

    if (chkReviewConfirm) chkReviewConfirm.checked = (app.status === 'APPROVED');

    if (app.status === 'APPROVED') {
      btnApprove.classList.add('d-none');
      btnReject.classList.add('d-none');
      btnDownloadFinal.classList.remove('d-none');
      if (verifyBox) verifyBox.classList.add('d-none');
    } else {
      btnApprove.classList.remove('d-none');
      btnReject.classList.remove('d-none');
      btnDownloadFinal.classList.add('d-none');
      if (verifyBox) verifyBox.classList.remove('d-none');
    }

    const bizDocPreview = document.getElementById('reviewBizDocPreview');
    if (app.bizRegDocFile && app.bizRegDocFile.data) {
      if (app.bizRegDocFile.type && app.bizRegDocFile.type.startsWith('image/')) {
        bizDocPreview.innerHTML = `<img src="${app.bizRegDocFile.data}" style="max-width:100%; max-height:240px; object-fit:contain; border:1px solid #cbd5e1; border-radius:4px;" />`;
      } else {
        bizDocPreview.innerHTML = `
          <div style="padding:14px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px;">
            📄 <strong>첨부된 문서:</strong> ${escapeHtml(app.bizRegDocFile.name)}
            <div style="margin-top:8px;">
              <a href="${app.bizRegDocFile.data}" target="_blank" class="btn btn-outline" style="font-size:12px; padding:4px 10px;">새 창에서 열기</a>
            </div>
          </div>
        `;
      }
    } else {
      bizDocPreview.innerHTML = '<span style="color:#94a3b8;">첨부된 사본 없음</span>';
    }

    const sealPreview = document.getElementById('reviewSealPreview');
    if (app.sealImage) {
      sealPreview.innerHTML = `<img src="${app.sealImage}" style="width:68px; height:68px; object-fit:contain; border:1px solid #e2e8f0; border-radius:4px; background:#fff;" />`;
    } else {
      sealPreview.innerHTML = '<span style="color:#94a3b8;">미등록</span>';
    }

    const tabBtns = modal.querySelectorAll('.preview-tab-btn');
    tabBtns.forEach((b, i) => b.classList.toggle('active', i === 0));
    renderAdminReviewContractDoc(app, 'FINAL_GAP');

    modal.classList.remove('d-none');
  };

  window.switchAdminReviewDocTab = function (mode, btnEl) {
    if (!currentReviewAppId) return;
    const app = window.DGHEStorage.getApplicationById(currentReviewAppId);
    if (!app) return;

    if (btnEl && btnEl.parentElement) {
      btnEl.parentElement.querySelectorAll('.preview-tab-btn').forEach(b => b.classList.remove('active'));
      btnEl.classList.add('active');
    }
    renderAdminReviewContractDoc(app, mode);
  };

  function renderAdminReviewContractDoc(app, mode) {
    const contractViewer = document.getElementById('reviewContractViewer');
    if (!window.DGHEPDFEngine || !contractViewer) return;

    if (mode === 'FINAL_GAP') {
      contractViewer.innerHTML = window.DGHEPDFEngine.renderContractHTML(app, { isDraft: false, copyType: 'GAP' });
    } else if (mode === 'FINAL_EUL') {
      contractViewer.innerHTML = window.DGHEPDFEngine.renderContractHTML(app, { isDraft: false, copyType: 'EUL' });
    } else {
      contractViewer.innerHTML = window.DGHEPDFEngine.renderContractHTML(app, { isDraft: true, copyType: 'SINGLE' });
    }
  }

  window.closeReviewModal = function () {
    const modal = document.getElementById('reviewModal');
    if (modal) modal.classList.add('d-none');
  };

  window.handleApproveCurrent = function () {
    if (!currentReviewAppId) return;

    const chkReviewConfirm = document.getElementById('chkAdminReviewConfirm');
    if (chkReviewConfirm && !chkReviewConfirm.checked) {
      alert('우측 전자계약서 미리보기에서 맵핑 생성된 계약서 내용을 검토하신 후, 좌측 하단의 [승인 전 완성 계약서 최종 검토 확인] 체크박스에 체크해주세요.');
      chkReviewConfirm.focus();
      return;
    }

    const conf = confirm(
      '검토하신 위수탁계약서를 최종 승인 및 발급하시겠습니까?\n\n- 승인 즉시 진위확인용 일련번호(DGHE-...)가 자동 부여됩니다.\n- 기관장 관인·민원인 도장 날인 및 상·하 나란히 찍힌 디지털 간인이 포함된 계약서(수탁자·위탁자 보관용)가 발급되며, 민원인은 위탁자 보관용을 1회 다운로드할 수 있습니다.'
    );
    if (!conf) return;

    const res = window.DGHEStorage.approveApplication(currentReviewAppId);
    if (res.success) {
      showAdminToast(`승인 및 계약서 발급이 완료되었습니다! 일련번호: [${res.application.serialNumber}]`, 'success');
      closeReviewModal();
      renderDashboard();
    } else {
      alert(res.message);
    }
  };

  window.handleOpenRejectModal = function () {
    const rejectModal = document.getElementById('rejectModal');
    const inputReason = document.getElementById('rejectReasonInput');
    if (inputReason) inputReason.value = '제출하신 사업자등록증 상의 대표자명과 입력 정보가 일치하지 않아 반려합니다. 수정 후 재신청 부탁드립니다.';
    rejectModal.classList.remove('d-none');
  };

  window.closeRejectModal = function () {
    const rejectModal = document.getElementById('rejectModal');
    if (rejectModal) rejectModal.classList.add('d-none');
  };

  window.handleConfirmReject = function () {
    if (!currentReviewAppId) return;
    const reason = document.getElementById('rejectReasonInput').value.trim();
    if (!reason) {
      alert('반려 사유를 필수로 입력해주세요.');
      return;
    }

    const res = window.DGHEStorage.rejectApplication(currentReviewAppId, reason);
    if (res.success) {
      showAdminToast('신청 건이 반려 처리되었습니다.', 'warning');
      closeRejectModal();
      closeReviewModal();
      renderDashboard();
    } else {
      alert(res.message);
    }
  };

  window.handleDownloadFinalFromReview = function () {
    if (!currentReviewAppId) return;
    const app = window.DGHEStorage.getApplicationById(currentReviewAppId);
    if (app && window.DGHEPDFEngine) {
      window.DGHEPDFEngine.exportContractPackage(app, true);
    }
  };

  // -------------------------------------------------------------
  // 7. 의약품(MED) / 화장품(COS) 2종 양식 전환 & 업로드 & 다중 맵핑
  // -------------------------------------------------------------
  window.switchEditingTemplateType = function (targetType) {
    if (targetType !== 'MED' && targetType !== 'COS') return;
    activeEditType = targetType;

    const config = window.DGHEStorage.getAdminConfig();
    config.activeEditType = activeEditType;
    window.DGHEStorage.saveAdminConfig(config);

    loadTemplateAndMappingSettings();
    showAdminToast(
      activeEditType === 'MED'
        ? '💊 [의약품 위수탁계약서] 양식 편집 화면으로 전환되었습니다.'
        : '💄 [화장품 위수탁계약서] 양식 편집 화면으로 전환되었습니다.',
      'info'
    );
  };

  function initSealAndTemplateSettings() {
    // 1) 기관장 관인 업로드
    const sealUpload = document.getElementById('sealImageUpload');
    const btnResetDefaultSeal = document.getElementById('btnResetDefaultSeal');

    if (sealUpload) {
      sealUpload.addEventListener('change', function (e) {
        const file = e.target.files[0];
        if (!file) return;

        processTransparentSealUpload(file, function (transparentDataUrl) {
          const config = window.DGHEStorage.getAdminConfig();
          config.institutionSealData = transparentDataUrl;
          window.DGHEStorage.saveAdminConfig(config);

          updateSealPreviewElements(transparentDataUrl);
          renderVisualMappingWorkspace();
          showAdminToast('새로운 기관장 관인(직인)이 등록 및 투명화 적용되었습니다.', 'success');
        });
      });
    }

    if (btnResetDefaultSeal) {
      btnResetDefaultSeal.addEventListener('click', function () {
        if (!confirm('기본 내장된 대구광역시보건환경연구원장 관인 이미지로 복원하시겠습니까?')) return;
        const config = window.DGHEStorage.getAdminConfig();
        config.institutionSealData = null;
        window.DGHEStorage.saveAdminConfig(config);
        updateSealPreviewElements('./assets/default_seal.png');
        renderVisualMappingWorkspace();
        showAdminToast('기본 기관장 관인 이미지로 복원되었습니다.', 'info');
      });
    }

    // 2) 현재 선택된 양식(MED 또는 COS) 베이스 파일 업로드 (PDF 또는 그림파일)
    const baseTemplateUpload = document.getElementById('baseTemplateUpload');
    const btnResetDefaultTemplate = document.getElementById('btnResetDefaultTemplate');
    const pdfPageSelect = document.getElementById('pdfPageSelect');

    if (baseTemplateUpload) {
      baseTemplateUpload.addEventListener('change', async function (e) {
        const file = e.target.files[0];
        if (!file) return;

        const fileName = file.name;
        const lowerName = fileName.toLowerCase();
        const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
        const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(lowerName);

        if (!isPdf && !isImage) {
          alert('PDF 파일(.pdf) 또는 그림 파일(.png, .jpg, .jpeg)을 선택해주세요.');
          return;
        }

        updateTemplateStatusBanner(`⏳ [${fileName}] 양식을 고화질 미리보기로 불러오는 중입니다...`, '#1d4ed8', '#eff6ff');

        if (isPdf) {
          await handlePdfTemplateFileUpload(file, activeEditType);
        } else {
          handleImageTemplateFileUpload(file, activeEditType);
        }
      });
    }

    if (pdfPageSelect) {
      pdfPageSelect.addEventListener('change', async function () {
        const pageNum = parseInt(this.value, 10) || 1;
        await renderSelectedPdfPageToTemplate(pageNum, activeEditType);
      });
    }

    if (btnResetDefaultTemplate) {
      btnResetDefaultTemplate.addEventListener('click', function () {
        const typeLabel = activeEditType === 'MED' ? '의약품' : '화장품';
        if (!confirm(`[${typeLabel} 위수탁계약서]를 연구원 기본 내장 표준 양식으로 복원하시겠습니까?`)) return;

        loadedPdfDocs[activeEditType] = null;
        const pdfPageWrap = document.getElementById('pdfPageSelectWrap');
        if (pdfPageWrap) pdfPageWrap.classList.add('d-none');

        const config = window.DGHEStorage.getAdminConfig();
        const tpl = config.templates[activeEditType];
        tpl.baseTemplateImageData = null;
        tpl.baseTemplateRawPdf = null;
        tpl.baseTemplateType = 'default';
        tpl.baseTemplatePageNum = 1;
        tpl.baseTemplateTotalPages = 1;
        tpl.baseTemplateName = `표준 ${typeLabel} 위수탁계약서 (연구원 기본 내장 양식)`;
        window.DGHEStorage.saveAdminConfig(config);

        if (baseTemplateUpload) baseTemplateUpload.value = '';
        loadTemplateAndMappingSettings();
        showAdminToast(`[${typeLabel}] 기본 표준 위수탁계약서 양식으로 복원되었습니다.`, 'info');
      });
    }

    // 3) 반대쪽 양식으로 맵핑 복사 버튼
    const btnCopyOther = document.getElementById('btnCopyMappingToOtherType');
    if (btnCopyOther) {
      btnCopyOther.addEventListener('click', function () {
        const fromKor = activeEditType === 'MED' ? '의약품' : '화장품';
        const toType = activeEditType === 'MED' ? 'COS' : 'MED';
        const toKor = toType === 'MED' ? '의약품' : '화장품';

        if (!confirm(`현재 편집 중인 [${fromKor} 계약서]의 모든 마커 배치·수기입력·간인 설정을 [${toKor} 계약서] 양식으로 똑같이 복사하시겠습니까?`)) return;

        const config = window.DGHEStorage.getAdminConfig();
        const srcTpl = config.templates[activeEditType];
        const dstTpl = config.templates[toType];

        dstTpl.mappingItems = JSON.parse(JSON.stringify(srcTpl.mappingItems));
        dstTpl.ganinConfig = JSON.parse(JSON.stringify(srcTpl.ganinConfig || { enabled: true, y: 410, size: 62 }));
        dstTpl.mappingVerified = false;
        window.DGHEStorage.saveAdminConfig(config);

        updateTypeSwitcherHeaders(config);
        showAdminToast(`[${fromKor}] 맵핑 설정이 [${toKor} 위수탁계약서]로 복사되었습니다!`, 'success');
      });
    }

    // 4) 수기 직접 입력창 엔터키 지원
    const customInput = document.getElementById('customManualTextInput');
    if (customInput) {
      customInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          window.handleAddCustomManualText();
        }
      });
    }

    // 5) 간인 설정(활성화, Y위치, 크기) 실시간 이벤트
    const ganinChk = document.getElementById('ganinEnabledChk');
    const ganinY = document.getElementById('ganinYInput');
    const ganinSize = document.getElementById('ganinSizeInput');
    [ganinChk, ganinY, ganinSize].forEach(el => {
      if (el) {
        el.addEventListener('input', function () {
          const config = window.DGHEStorage.getAdminConfig();
          const tpl = config.templates[activeEditType];
          tpl.ganinConfig = {
            enabled: ganinChk ? ganinChk.checked : true,
            y: ganinY ? (parseInt(ganinY.value, 10) || 410) : 410,
            size: ganinSize ? (parseInt(ganinSize.value, 10) || 62) : 62
          };
          tpl.mappingVerified = false;
          window.DGHEStorage.saveAdminConfig(config);
          renderGaninGuideOnCanvas(config);
          if (isCanvasLivePreviewMode) renderInlineLivePreview();
          updateVerifiedBadgeUI(false);
        });
      }
    });

    // 6) 모드 전환 및 STEP 3 검토 모달 버튼
    const btnToggleCanvasMode = document.getElementById('btnToggleCanvasMode');
    if (btnToggleCanvasMode) {
      btnToggleCanvasMode.addEventListener('click', function () {
        isCanvasLivePreviewMode = !isCanvasLivePreviewMode;
        updateCanvasPreviewModeUI();
      });
    }

    const btnVerifyTop = document.getElementById('btnOpenMappingVerifyModal');
    const btnVerifyBottom = document.getElementById('btnOpenMappingVerifyModalBottom');
    [btnVerifyTop, btnVerifyBottom].forEach(btn => {
      if (btn) btn.addEventListener('click', () => openMappingVerifyModal());
    });

    const btnQuickSave = document.getElementById('btnQuickSaveMapping');
    if (btnQuickSave) {
      btnQuickSave.addEventListener('click', function () {
        const typeKor = activeEditType === 'MED' ? '의약품' : '화장품';
        const config = window.DGHEStorage.getAdminConfig();
        const tpl = config.templates[activeEditType];
        const autoTitle = `[임시저장] ${typeKor} 위수탁계약서 (${tpl.baseTemplateName || '표준양식'})`;
        window.DGHEStorage.saveFormTemplateToLibrary({
          title: autoTitle,
          templateConfig: tpl,
          institutionSealData: config.institutionSealData
        });
        renderSavedFormLibraryUI();
        showAdminToast(`💾 [${autoTitle}]이 양식 보관함에 임시저장 및 등록되었습니다! 다음번에도 상단 양식 보관함에서 바로 불러올 수 있습니다.`, 'success');
      });
    }

    // 7) PC에 저장된 양식 파일(.json) 업로드하여 등록 및 불러오기
    const importFormFileInput = document.getElementById('importFormFileInput');
    if (importFormFileInput) {
      importFormFileInput.addEventListener('change', function (e) {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function (evt) {
          try {
            const parsed = JSON.parse(evt.target.result);
            if (!parsed || !parsed.templateConfig || !Array.isArray(parsed.templateConfig.mappingItems)) {
              alert('올바른 위수탁계약서 맵핑 양식 파일(.json)이 아닙니다.');
              return;
            }
            const savedRecord = window.DGHEStorage.saveFormTemplateToLibrary({
              title: parsed.title || file.name.replace(/\.json$/i, ''),
              templateConfig: parsed.templateConfig,
              institutionSealData: parsed.institutionSealData || null
            });
            applySavedFormPresetToWorkspace(savedRecord);
            importFormFileInput.value = '';
          } catch (err) {
            alert('양식 파일을 읽는 중 오류가 발생했습니다: ' + err.message);
          }
        };
        reader.readAsText(file);
      });
    }

    const btnResetCoords = document.getElementById('btnResetDefaultCoords');
    if (btnResetCoords) {
      btnResetCoords.addEventListener('click', function () {
        const typeKor = activeEditType === 'MED' ? '의약품' : '화장품';
        if (!confirm(`[${typeKor} 위수탁계약서]의 모든 마커와 크기를 기본 초기 상태로 되돌리시겠습니까?`)) return;
        const config = window.DGHEStorage.getAdminConfig();
        config.templates[activeEditType].mappingItems = window.DGHEStorage.getDefaultMappingItems();
        config.templates[activeEditType].ganinConfig = { enabled: true, y: 410, size: 62 };
        config.templates[activeEditType].mappingVerified = false;
        window.DGHEStorage.saveAdminConfig(config);
        loadTemplateAndMappingSettings();
        showAdminToast(`[${typeKor}] 기본 초기 마커로 초기화되었습니다.`, 'info');
      });
    }
  }

  // 그림파일 업로드 처리 (A4 고화질 최적화 압축으로 용량 초과 방지)
  function handleImageTemplateFileUpload(file, targetType) {
    const reader = new FileReader();
    reader.onload = function (evt) {
      const rawDataUrl = evt.target.result;
      const img = new Image();
      img.onload = function () {
        const targetW = Math.min(1150, img.width || 1050);
        const scale = targetW / (img.width || 1050);
        const targetH = Math.round((img.height || 1485) * scale);
        const offCanvas = document.createElement('canvas');
        offCanvas.width = targetW;
        offCanvas.height = targetH;
        const ctx = offCanvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const optimizedDataUrl = offCanvas.toDataURL('image/jpeg', 0.88);

        loadedPdfDocs[targetType] = null;
        const pdfPageWrap = document.getElementById('pdfPageSelectWrap');
        if (pdfPageWrap) pdfPageWrap.classList.add('d-none');

        const config = window.DGHEStorage.getAdminConfig();
        const tpl = config.templates[targetType];
        tpl.baseTemplateImageData = optimizedDataUrl;
        tpl.baseTemplateRawPdf = null;
        tpl.baseTemplateType = 'image';
        tpl.baseTemplatePageNum = 1;
        tpl.baseTemplateTotalPages = 1;
        tpl.baseTemplateName = file.name;
        tpl.mappingVerified = false;
        window.DGHEStorage.saveAdminConfig(config);

        loadTemplateAndMappingSettings();
        showAdminToast(`그림파일 양식 [${file.name}]이 미리보기에 적용되었습니다.`, 'success');
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  }

  // PDF 파일 업로드 처리 (PDF.js 고화질 변환)
  async function handlePdfTemplateFileUpload(file, targetType) {
    try {
      const arrayBuffer = await file.arrayBuffer();

      if (!window.pdfjsLib) {
        throw new Error('PDF.js 라이브러리가 로드되지 않았습니다.');
      }

      const uint8Array = new Uint8Array(arrayBuffer);
      const pdfDoc = await window.pdfjsLib.getDocument({ data: uint8Array }).promise;
      loadedPdfDocs[targetType] = pdfDoc;

      const totalPages = pdfDoc.numPages || 1;
      const renderedJpgUrl = await renderPdfPageToDataUrl(pdfDoc, 1);

      const config = window.DGHEStorage.getAdminConfig();
      const tpl = config.templates[targetType];
      tpl.baseTemplateImageData = renderedJpgUrl;
      tpl.baseTemplateRawPdf = null;
      tpl.baseTemplateType = 'pdf';
      tpl.baseTemplatePageNum = 1;
      tpl.baseTemplateTotalPages = totalPages;
      tpl.baseTemplateName = file.name;
      tpl.mappingVerified = false;
      window.DGHEStorage.saveAdminConfig(config);

      loadTemplateAndMappingSettings();
      showAdminToast(`PDF 계약서 양식 [${file.name}]이 미리보기 캔버스에 선명하게 표시되었습니다!`, 'success');
    } catch (err) {
      console.error('PDF 렌더링 오류:', err);
      updateTemplateStatusBanner(`⚠️ PDF 파일 변환 중 오류가 발생했습니다 (${err.message}).`, '#b91c1c', '#fef2f2');
      alert('PDF 양식을 미리보기로 변환하는 중 오류가 발생했습니다.');
    }
  }

  async function renderSelectedPdfPageToTemplate(pageNum, targetType) {
    try {
      const config = window.DGHEStorage.getAdminConfig();
      const tpl = config.templates[targetType];

      if (!loadedPdfDocs[targetType]) return;

      const renderedJpgUrl = await renderPdfPageToDataUrl(loadedPdfDocs[targetType], pageNum);
      tpl.baseTemplateImageData = renderedJpgUrl;
      tpl.baseTemplatePageNum = pageNum;
      tpl.mappingVerified = false;
      window.DGHEStorage.saveAdminConfig(config);

      loadTemplateAndMappingSettings();
      showAdminToast(`PDF ${pageNum}페이지가 미리보기에 적용되었습니다.`, 'info');
    } catch (e) {
      console.error(e);
    }
  }

  async function renderPdfPageToDataUrl(pdfDoc, pageNum) {
    const page = await pdfDoc.getPage(pageNum);
    const baseViewport = page.getViewport({ scale: 1.0 });
    const scale = 1100 / baseViewport.width;
    const viewport = page.getViewport({ scale: scale });

    const offCanvas = document.createElement('canvas');
    offCanvas.width = viewport.width;
    offCanvas.height = viewport.height;
    const ctx = offCanvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, offCanvas.width, offCanvas.height);

    await page.render({ canvasContext: ctx, viewport: viewport }).promise;
    return offCanvas.toDataURL('image/jpeg', 0.88);
  }

  function readFileAsDataURLPromise(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = e => resolve(e.target.result);
      r.onerror = err => reject(err);
      r.readAsDataURL(file);
    });
  }

  function processTransparentSealUpload(file, callback) {
    const reader = new FileReader();
    reader.onload = function (evt) {
      const img = new Image();
      img.onload = function () {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);

        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i] > 220 && d[i + 1] > 220 && d[i + 2] > 220) d[i + 3] = 0;
        }
        ctx.putImageData(imgData, 0, 0);
        callback(canvas.toDataURL('image/png'));
      };
      img.src = evt.target.result;
    };
    reader.readAsDataURL(file);
  }

  function updateSealPreviewElements(sealSrc) {
    const fallback = window.DGHEPDFEngine ? window.DGHEPDFEngine.getFallbackDirectorSeal() : '';
    const imgPreview = document.getElementById('settingSealPreview');
    if (imgPreview) {
      imgPreview.src = sealSrc;
      imgPreview.onerror = function () { if (fallback) this.src = fallback; };
    }
  }

  function updateTemplateStatusBanner(text, textColor, bgColor) {
    const el = document.getElementById('currentTemplateStatus');
    if (!el) return;
    el.textContent = text;
    if (textColor) el.style.color = textColor;
    if (bgColor) el.style.backgroundColor = bgColor;
  }

  function updateVerifiedBadgeUI(isVerified, verifiedAt) {
    const badge = document.getElementById('mappingVerifiedBadge');
    if (!badge) return;
    const typeKor = activeEditType === 'MED' ? '의약품' : '화장품';
    if (isVerified) {
      const timeStr = verifiedAt ? ` (${new Date(verifiedAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })} 확정)` : '';
      badge.textContent = `✓ [${typeKor}] 계약서 검토 및 좌표 확정 완료${timeStr}`;
      badge.style.color = '#15803d';
      badge.style.background = '#dcfce7';
    } else {
      badge.textContent = `⚠️ [${typeKor}] 변경사항 있음 — [STEP 3. 만들어진 계약서 검토 및 확정]을 진행해주세요`;
      badge.style.color = '#b45309';
      badge.style.background = '#fef3c7';
    }
  }

  function updateTypeSwitcherHeaders(config) {
    const isMed = activeEditType === 'MED';
    const btnMed = document.getElementById('btnEditTypeMED');
    const btnCos = document.getElementById('btnEditTypeCOS');
    const medTag = document.getElementById('medActiveTag');
    const cosTag = document.getElementById('cosActiveTag');
    const medSub = document.getElementById('medTplSubStatus');
    const cosSub = document.getElementById('cosTplSubStatus');

    if (btnMed) btnMed.className = `tpl-type-btn ${isMed ? 'active-med' : ''}`;
    if (btnCos) btnCos.className = `tpl-type-btn ${!isMed ? 'active-cos' : ''}`;

    if (medTag) {
      medTag.textContent = isMed ? '현재 편집중' : '클릭하여 전환';
      medTag.className = isMed ? 'badge badge-approved' : 'badge badge-pending';
      medTag.style.background = isMed ? '' : '#e2e8f0';
      medTag.style.color = isMed ? '' : '#475569';
    }
    if (cosTag) {
      cosTag.textContent = !isMed ? '현재 편집중' : '클릭하여 전환';
      cosTag.className = !isMed ? 'badge badge-approved' : 'badge badge-pending';
      cosTag.style.background = !isMed ? '' : '#e2e8f0';
      cosTag.style.color = !isMed ? '' : '#475569';
    }

    if (medSub && config.templates.MED) {
      medSub.textContent = `적용 양식: ${config.templates.MED.baseTemplateName} (마커 ${config.templates.MED.mappingItems.length}개)`;
    }
    if (cosSub && config.templates.COS) {
      cosSub.textContent = `적용 양식: ${config.templates.COS.baseTemplateName} (마커 ${config.templates.COS.mappingItems.length}개)`;
    }

    const step1Title = document.getElementById('step1CardTitle');
    const step2Title = document.getElementById('step2CardTitle');
    const uploadBoxTitle = document.getElementById('uploadBoxTitle');
    const badgeIcon = isMed ? '💊 의약품 위수탁계약서' : '💄 화장품 위수탁계약서';

    if (step1Title) step1Title.textContent = `STEP 1. [${badgeIcon}] 베이스 양식(PDF / 그림파일) 및 기관장 관인 등록`;
    if (step2Title) step2Title.textContent = `STEP 2. [${badgeIcon}] 다중 항목·수기입력 맵핑 및 크기 조절`;
    if (uploadBoxTitle) uploadBoxTitle.textContent = `📄 ${isMed ? '의약품' : '화장품'} 계약서 베이스 양식 업로드 (PDF 파일 또는 그림 파일)`;
  }

  function loadTemplateAndMappingSettings() {
    const config = window.DGHEStorage.getAdminConfig();
    activeEditType = config.activeEditType === 'COS' ? 'COS' : 'MED';
    const tpl = config.templates[activeEditType];

    updateSealPreviewElements(config.institutionSealData || './assets/default_seal.png');
    updateTypeSwitcherHeaders(config);

    // PDF 다중 페이지 셀렉터 상태 동기화
    const pdfPageWrap = document.getElementById('pdfPageSelectWrap');
    const pdfPageSelect = document.getElementById('pdfPageSelect');
    if (pdfPageWrap && pdfPageSelect) {
      if (tpl.baseTemplateType === 'pdf' && (tpl.baseTemplateTotalPages || 1) > 1) {
        const total = tpl.baseTemplateTotalPages;
        pdfPageSelect.innerHTML = Array.from({ length: total }, (_, i) =>
          `<option value="${i + 1}" ${(i + 1) === (tpl.baseTemplatePageNum || 1) ? 'selected' : ''}>${i + 1} 페이지 (전체 ${total}p)</option>`
        ).join('');
        pdfPageWrap.classList.remove('d-none');
      } else {
        pdfPageWrap.classList.add('d-none');
      }
    }

    if (tpl.baseTemplateImageData) {
      const typeLabel = tpl.baseTemplateType === 'pdf' ? 'PDF 양식 고화질 적용됨' : '그림파일 양식 적용됨';
      updateTemplateStatusBanner(`✓ 현재 적용 양식: ${tpl.baseTemplateName} (${typeLabel})`, '#1e40af', '#eff6ff');
    } else {
      updateTemplateStatusBanner(`✓ 현재 적용 양식: ${tpl.baseTemplateName}`, '#166534', '#f0fdf4');
    }

    // 간인 컨트롤 동기화
    const ganinCfg = tpl.ganinConfig || { enabled: true, y: 410, size: 62 };
    const ganinChk = document.getElementById('ganinEnabledChk');
    const ganinY = document.getElementById('ganinYInput');
    const ganinSize = document.getElementById('ganinSizeInput');
    if (ganinChk) ganinChk.checked = ganinCfg.enabled !== false;
    if (ganinY) ganinY.value = ganinCfg.y || 410;
    if (ganinSize) ganinSize.value = ganinCfg.size || 62;

    updateVerifiedBadgeUI(tpl.mappingVerified !== false, tpl.mappingVerifiedAt);
    renderSavedFormLibraryUI();
    renderVisualMappingWorkspace();
  }

  // -------------------------------------------------------------
  // ★ 7-2. 임시저장·맵핑완료 계약서 양식 보관함 (등록 / 불러오기 / 삭제 / 파일백업)
  // -------------------------------------------------------------
  function renderSavedFormLibraryUI() {
    const selectEl = document.getElementById('savedFormPresetSelect');
    const quickListEl = document.getElementById('savedFormPresetQuickList');
    const titleInput = document.getElementById('presetFormTitleInput');
    if (!selectEl || !window.DGHEStorage) return;

    const list = window.DGHEStorage.getSavedFormTemplates();
    const typeKor = activeEditType === 'MED' ? '의약품' : '화장품';
    if (titleInput && !titleInput.value) {
      const today = window.DGHEStorage.formatDate(new Date());
      titleInput.placeholder = `예: ${today} ${typeKor} 위수탁 맵핑완료 양식`;
    }

    if (list.length === 0) {
      selectEl.innerHTML = '<option value="">-- 아직 등록(저장)된 계약서 양식이 없습니다 --</option>';
      if (quickListEl) {
        quickListEl.innerHTML = '<span style="font-size:11.5px; color:#64748b;">💡 좌측에서 <strong>[+ 양식 등록(저장)]</strong> 또는 하단 <strong>[💾 현재 양식 임시 저장]</strong>을 누르면 이곳에 등록되어 언제든 다시 불러올 수 있습니다.</span>';
      }
      return;
    }

    selectEl.innerHTML = list.map(item => {
      const badge = item.contractType === 'COS' ? '[화장품]' : '[의약품]';
      const dt = item.savedAt ? new Date(item.savedAt).toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
      return `<option value="${item.id}">${badge} ${escapeHtml(item.title)} (마커 ${item.markerCount}개 · ${dt})</option>`;
    }).join('');

    if (quickListEl) {
      quickListEl.innerHTML = `<span style="font-size:11.5px; font-weight:bold; color:#334155; margin-right:4px;">📌 등록된 양식 바로 불러오기:</span>` +
        list.slice(0, 6).map(item => {
          const isCos = item.contractType === 'COS';
          const color = isCos ? '#0f766e' : '#154687';
          const bg = isCos ? '#f0fdfa' : '#eff6ff';
          const border = isCos ? '#99f6e4' : '#bfdbfe';
          return `
            <button type="button" onclick="handleLoadSelectedFormPreset('${item.id}')"
                    style="padding:4px 10px; font-size:11.5px; font-weight:700; color:${color}; background:${bg}; border:1px solid ${border}; border-radius:14px; cursor:pointer;">
              ${isCos ? '💄' : '💊'} ${escapeHtml(item.title)} 불러오기
            </button>
          `;
        }).join('');
    }
  }

  window.handleRegisterCurrentFormPreset = function () {
    const titleInput = document.getElementById('presetFormTitleInput');
    const config = window.DGHEStorage.getAdminConfig();
    const tpl = config.templates[activeEditType];
    const typeKor = activeEditType === 'MED' ? '의약품' : '화장품';
    const rawTitle = titleInput ? titleInput.value.trim() : '';
    const finalTitle = rawTitle || `${window.DGHEStorage.formatDate(new Date())} ${typeKor} 맵핑완료 양식 (${tpl.baseTemplateName || '표준'})`;

    const saved = window.DGHEStorage.saveFormTemplateToLibrary({
      title: finalTitle,
      templateConfig: tpl,
      institutionSealData: config.institutionSealData
    });

    if (titleInput) titleInput.value = '';
    renderSavedFormLibraryUI();
    const selectEl = document.getElementById('savedFormPresetSelect');
    if (selectEl && saved) selectEl.value = saved.id;

    showAdminToast(`✅ [${saved.title}] 양식이 보관함에 등록되었습니다! 언제든 [양식 불러오기]로 재사용할 수 있습니다.`, 'success');
  };

  window.handleLoadSelectedFormPreset = function (presetIdOverride) {
    const selectEl = document.getElementById('savedFormPresetSelect');
    const targetId = presetIdOverride || (selectEl ? selectEl.value : '');
    if (!targetId) {
      alert('불러올 등록 양식을 먼저 선택해주세요.');
      return;
    }

    const record = window.DGHEStorage.getFormTemplateFromLibrary(targetId);
    if (!record || !record.templateConfig) {
      alert('선택한 양식 데이터를 찾을 수 없습니다.');
      return;
    }

    const targetTypeKor = activeEditType === 'MED' ? '의약품' : '화장품';
    if (!confirm(`등록된 [${record.title}] 양식(마커 ${record.markerCount}개)을 현재 [${targetTypeKor} 위수탁계약서] 편집 화면으로 불러오시겠습니까?`)) {
      return;
    }

    applySavedFormPresetToWorkspace(record);
  };

  function applySavedFormPresetToWorkspace(record) {
    const config = window.DGHEStorage.getAdminConfig();
    const loadedTpl = JSON.parse(JSON.stringify(record.templateConfig));
    loadedTpl.contractType = activeEditType;
    loadedTpl.label = activeEditType === 'COS' ? '화장품 위수탁계약서' : '의약품 위수탁계약서';

    config.templates[activeEditType] = loadedTpl;
    if (record.institutionSealData && !config.institutionSealData) {
      config.institutionSealData = record.institutionSealData;
    }
    window.DGHEStorage.saveAdminConfig(config);

    loadTemplateAndMappingSettings();
    showAdminToast(`📂 [${record.title}] 양식과 모든 마커 맵핑 설정이 성공적으로 불러와졌습니다!`, 'success');
  }

  window.handleDeleteSelectedFormPreset = function () {
    const selectEl = document.getElementById('savedFormPresetSelect');
    const targetId = selectEl ? selectEl.value : '';
    if (!targetId) {
      alert('삭제할 양식을 선택해주세요.');
      return;
    }
    const record = window.DGHEStorage.getFormTemplateFromLibrary(targetId);
    if (!record) return;
    if (!confirm(`보관함에 등록된 [${record.title}] 양식을 삭제하시겠습니까?`)) return;

    window.DGHEStorage.deleteFormTemplateFromLibrary(targetId);
    renderSavedFormLibraryUI();
    showAdminToast(`등록된 양식 [${record.title}]이 삭제되었습니다.`, 'info');
  };

  window.handleExportCurrentFormFile = function () {
    const config = window.DGHEStorage.getAdminConfig();
    const tpl = config.templates[activeEditType];
    const typeKor = activeEditType === 'MED' ? '의약품' : '화장품';
    const today = window.DGHEStorage.formatDate(new Date());
    const exportPayload = {
      version: '2.0',
      title: `${today}_${typeKor}_위수탁계약서_맵핑양식`,
      exportedAt: new Date().toISOString(),
      contractType: activeEditType,
      templateConfig: tpl,
      institutionSealData: config.institutionSealData || null
    };

    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `대구보건환경연구원_${typeKor}_위수탁계약서_맵핑양식_${today}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showAdminToast(`💾 [${typeKor}] 맵핑완료 양식 파일(.json)이 PC에 다운로드되었습니다. 언제든 [양식 파일 등록/불러오기]로 재사용 가능합니다.`, 'success');
  };

  // -------------------------------------------------------------
  // 8. 다중 마커 추가 / 수기 직접 입력 추가 / 복제 / 삭제
  // -------------------------------------------------------------
  window.addMappingItemByType = function (fieldKey) {
    const meta = FIELD_CATALOG[fieldKey];
    if (!meta) return;

    const config = window.DGHEStorage.getAdminConfig();
    const tpl = config.templates[activeEditType];
    const items = tpl.mappingItems;

    const sameKeyCount = items.filter(it => it.fieldKey === fieldKey).length + 1;
    const newId = `m_${fieldKey}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

    // 새 마커가 겹치지 않도록 살짝 오프셋 배치
    const offset = ((sameKeyCount - 1) % 5) * 18;
    const newItem = {
      id: newId,
      fieldKey: fieldKey,
      name: `${meta.baseName} #${sameKeyCount}`,
      type: meta.type,
      customValue: '',
      x: Math.min(480, 220 + offset),
      y: Math.min(850, 260 + offset),
      w: meta.defaultW,
      h: meta.defaultH,
      fontSize: meta.defaultFs,
      enabled: true
    };

    items.push(newItem);
    tpl.mappingVerified = false;
    window.DGHEStorage.saveAdminConfig(config);

    activeSelectedMarkerId = newId;
    renderVisualMappingWorkspace();
    updateTypeSwitcherHeaders(config);
    updateVerifiedBadgeUI(false);

    showAdminToast(`[${newItem.name}] 마커가 캔버스에 추가되었습니다. 원하는 위치로 드래그하세요!`, 'success');
  };

  window.handleAddCustomManualText = function () {
    const inputEl = document.getElementById('customManualTextInput');
    const rawText = inputEl ? inputEl.value.trim() : '';
    const customText = rawText || '직접 입력 문구';

    const config = window.DGHEStorage.getAdminConfig();
    const tpl = config.templates[activeEditType];
    const items = tpl.mappingItems;

    const customCount = items.filter(it => it.fieldKey === 'customText').length + 1;
    const newId = `m_custom_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const offset = ((customCount - 1) % 5) * 20;

    const newItem = {
      id: newId,
      fieldKey: 'customText',
      name: `수기입력 #${customCount}`,
      type: 'custom',
      customValue: customText,
      x: Math.min(460, 200 + offset),
      y: Math.min(820, 380 + offset),
      w: Math.max(130, Math.min(340, customText.length * 14 + 30)),
      h: 28,
      fontSize: 13,
      enabled: true
    };

    items.push(newItem);
    tpl.mappingVerified = false;
    window.DGHEStorage.saveAdminConfig(config);

    if (inputEl) inputEl.value = '';
    activeSelectedMarkerId = newId;
    renderVisualMappingWorkspace();
    updateTypeSwitcherHeaders(config);
    updateVerifiedBadgeUI(false);

    showAdminToast(`✏️ 수기 입력 마커 ["${customText}"]가 캔버스에 추가되었습니다!`, 'success');
  };

  window.duplicateMappingItem = function (itemId) {
    const config = window.DGHEStorage.getAdminConfig();
    const tpl = config.templates[activeEditType];
    const orig = tpl.mappingItems.find(it => it.id === itemId);
    if (!orig) return;

    const sameKeyCount = tpl.mappingItems.filter(it => it.fieldKey === orig.fieldKey).length + 1;
    const meta = FIELD_CATALOG[orig.fieldKey] || FIELD_CATALOG.customText;
    const newId = `m_${orig.fieldKey}_${Date.now()}`;

    const cloned = {
      ...JSON.parse(JSON.stringify(orig)),
      id: newId,
      name: `${meta.baseName} #${sameKeyCount}`,
      x: Math.min(620, (orig.x || 100) + 20),
      y: Math.min(900, (orig.y || 100) + 24)
    };

    tpl.mappingItems.push(cloned);
    tpl.mappingVerified = false;
    window.DGHEStorage.saveAdminConfig(config);

    activeSelectedMarkerId = newId;
    renderVisualMappingWorkspace();
    updateTypeSwitcherHeaders(config);
    updateVerifiedBadgeUI(false);
    showAdminToast(`[${cloned.name}] 마커가 복제 추가되었습니다.`, 'info');
  };

  window.removeMappingItem = function (itemId) {
    const config = window.DGHEStorage.getAdminConfig();
    const tpl = config.templates[activeEditType];
    const idx = tpl.mappingItems.findIndex(it => it.id === itemId);
    if (idx < 0) return;

    const removedName = tpl.mappingItems[idx].name;
    tpl.mappingItems.splice(idx, 1);
    tpl.mappingVerified = false;
    window.DGHEStorage.saveAdminConfig(config);

    renderVisualMappingWorkspace();
    updateTypeSwitcherHeaders(config);
    updateVerifiedBadgeUI(false);
    showAdminToast(`[${removedName}] 마커가 삭제되었습니다.`, 'info');
  };

  // -------------------------------------------------------------
  // 9. 캔버스 배경, 상·하 병렬 간인 가이드, 다중 드래그·리사이즈 마커 및 우측 컨트롤 렌더링
  // -------------------------------------------------------------
  function renderVisualMappingWorkspace() {
    const config = window.DGHEStorage.getAdminConfig();
    const tpl = config.templates[activeEditType];

    renderMappingCanvasBg(tpl);
    renderGaninGuideOnCanvas(config);
    renderMarkersAndControls(config, tpl);
    if (isCanvasLivePreviewMode) renderInlineLivePreview();
  }

  function renderMappingCanvasBg(tpl) {
    const bg = document.getElementById('mappingCanvasBg');
    if (!bg) return;

    const hasValidImage = !!(tpl.baseTemplateImageData && String(tpl.baseTemplateImageData).startsWith('data:image/'));
    if (hasValidImage) {
      bg.innerHTML = `
        <img src="${tpl.baseTemplateImageData}"
             style="width:700px; height:960px; object-fit:fill; display:block;"
             alt="업로드된 계약서 베이스 양식 미리보기" />
      `;
    } else if (window.DGHEPDFEngine) {
      bg.innerHTML = window.DGHEPDFEngine.renderStandardBackgroundHTML(activeEditType);
    }
  }

  function renderGaninGuideOnCanvas(config) {
    const ganinLayer = document.getElementById('mappingGaninPreviewLayer');
    if (!ganinLayer || !window.DGHEPDFEngine) return;

    const tpl = config.templates[activeEditType];
    const dSeal = config.institutionSealData || './assets/default_seal.png';
    ganinLayer.innerHTML = window.DGHEPDFEngine.renderDualStackedGaninHTML(
      'GAP',
      dSeal,
      SAMPLE_APPLICANT_SEAL,
      tpl.ganinConfig
    );
  }

  function renderMarkersAndControls(config, tpl) {
    const markersLayer = document.getElementById('mappingMarkersLayer');
    const controlsContainer = document.getElementById('mappingControlsContainer');
    const countBadge = document.getElementById('markerCountBadge');

    if (!markersLayer || !controlsContainer) return;

    const items = tpl.mappingItems || [];
    if (countBadge) countBadge.textContent = `총 ${items.length}개 배치됨`;

    const directorSealSrc = config.institutionSealData || './assets/default_seal.png';
    const fallbackSeal = window.DGHEPDFEngine ? window.DGHEPDFEngine.getFallbackDirectorSeal() : '';

    // 1) 캔버스 위 마커 DOM 생성 (모든 마커에 크기 조절 핸들 .marker-resize-handle 포함)
    markersLayer.innerHTML = items.map(item => {
      const meta = FIELD_CATALOG[item.fieldKey] || FIELD_CATALOG.customText;
      const x = Number(item.x) || 0;
      const y = Number(item.y) || 0;
      const w = Number(item.w) || meta.defaultW;
      const h = Number(item.h) || meta.defaultH;
      const fs = Number(item.fontSize) || meta.defaultFs;
      const isHidden = item.enabled === false ? 'd-none' : '';
      const isActive = item.id === activeSelectedMarkerId ? 'active-marker' : '';

      if (item.type === 'seal') {
        const isDirector = item.fieldKey === 'directorSeal';
        const badgeBg = isDirector ? '#dc2626' : '#2563eb';
        const innerHTML = isDirector
          ? `<img src="${directorSealSrc}" alt="관인" style="width:84%; height:84%; object-fit:contain; opacity:0.88; pointer-events:none;" onerror="this.src='${fallbackSeal}'">`
          : `<div style="width:74%; height:74%; border:2px solid #dc2626; border-radius:50%; display:flex; align-items:center; justify-content:center; color:#dc2626; font-size:10px; font-weight:800; opacity:0.8; pointer-events:none;">대표자인</div>`;

        return `
          <div class="drag-marker ${isHidden} ${isActive}" id="marker_${item.id}" data-id="${item.id}"
               style="position:absolute; left:${x}px; top:${y}px; width:${w}px; height:${h}px; border:2px dashed ${meta.borderColor}; background:${meta.bgColor}; border-radius:6px; cursor:move; display:flex; flex-direction:column; align-items:center; justify-content:center; color:${meta.textColor}; z-index:28;">
            <span style="position:absolute; top:-18px; left:-4px; background:${badgeBg}; color:#fff; font-size:9.5px; font-weight:bold; padding:1px 5px; border-radius:3px; white-space:nowrap; pointer-events:none;">
              ${meta.icon} ${escapeHtml(item.name)}
            </span>
            <span class="marker-delete-mini" onclick="removeMappingItem('${item.id}')" title="이 마커 삭제">&times;</span>
            ${innerHTML}
            <span class="marker-dim-label" style="position:absolute; bottom:1px; right:8px; font-size:8.5px; font-weight:bold; background:rgba(255,255,255,0.88); padding:0 3px; border-radius:2px; pointer-events:none;">
              ${w}×${h}
            </span>
            <div class="marker-resize-handle" data-resize-id="${item.id}" title="마우스 드래그하여 도장 크기 조절"></div>
          </div>
        `;
      } else {
        const displayValue = item.fieldKey === 'customText'
          ? (item.customValue || '직접 입력 문구')
          : meta.sampleText;

        return `
          <div class="drag-marker ${isHidden} ${isActive}" id="marker_${item.id}" data-id="${item.id}"
               style="position:absolute; left:${x}px; top:${y}px; width:${w}px; min-height:${h}px; padding:2px 7px; border:1.5px solid ${meta.borderColor}; background:${meta.bgColor}; border-radius:4px; cursor:move; font-size:${fs}px; font-weight:bold; color:${meta.textColor}; display:flex; align-items:center; z-index:22;">
            <span style="position:absolute; top:-16px; left:0; background:${meta.borderColor}; color:#fff; font-size:9px; font-weight:bold; padding:0px 5px; border-radius:2px; white-space:nowrap; pointer-events:none;">
              ${meta.icon} ${escapeHtml(item.name)} (${fs}px)
            </span>
            <span class="marker-delete-mini" onclick="removeMappingItem('${item.id}')" title="이 마커 삭제">&times;</span>
            <span class="marker-text-preview" style="pointer-events:none; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; width:100%;">
              ${escapeHtml(displayValue)}
            </span>
            <div class="marker-resize-handle" data-resize-id="${item.id}" title="마우스 드래그하여 가로폭 및 글자크기 조절"></div>
          </div>
        `;
      }
    }).join('');

    // 2) 우측 수치 및 수기 텍스트 컨트롤 카드 생성
    controlsContainer.innerHTML = items.map(item => {
      const meta = FIELD_CATALOG[item.fieldKey] || FIELD_CATALOG.customText;
      const isSeal = item.type === 'seal';
      const isCustom = item.fieldKey === 'customText';
      const isChecked = item.enabled !== false ? 'checked' : '';
      const isActiveRow = item.id === activeSelectedMarkerId ? 'active-row' : '';

      return `
        <div class="mapping-ctrl-row ${isActiveRow}" style="background:#ffffff; border:1px solid #cbd5e1; border-radius:6px; padding:8px 10px;" data-id="${item.id}">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
            <label style="display:flex; align-items:center; gap:5px; font-size:12px; font-weight:bold; color:${meta.textColor}; cursor:pointer;">
              <input type="checkbox" class="ctrl-enabled" data-id="${item.id}" ${isChecked}>
              <span>${meta.icon} ${escapeHtml(item.name)}</span>
            </label>
            <div style="display:flex; gap:4px;">
              <button type="button" class="btn btn-outline" style="padding:1px 6px; font-size:10.5px;" onclick="duplicateMappingItem('${item.id}')" title="이 항목 하나 더 복제 추가">
                +복제
              </button>
              <button type="button" class="btn btn-outline" style="padding:1px 6px; font-size:10.5px; color:#dc2626; border-color:#fca5a5;" onclick="removeMappingItem('${item.id}')" title="이 항목 삭제">
                삭제
              </button>
            </div>
          </div>

          ${isCustom ? `
            <div style="margin-bottom:6px;">
              <input type="text" class="form-control ctrl-custom-val" data-id="${item.id}" value="${escapeHtml(item.customValue || '')}" placeholder="계약서에 표시할 수기 입력 문구" style="font-size:12px; padding:4px 8px; height:auto; border-color:#f472b6; background:#fdf2f8;">
            </div>
          ` : ''}

          <div style="display:flex; gap:5px; align-items:center; flex-wrap:wrap;">
            <span style="font-size:10.5px; color:#475569; font-weight:600;">X:</span>
            <input type="number" class="form-control ctrl-x" data-id="${item.id}" value="${item.x}" style="width:54px; padding:2px 5px; font-size:11px; height:auto;">
            <span style="font-size:10.5px; color:#475569; font-weight:600;">Y:</span>
            <input type="number" class="form-control ctrl-y" data-id="${item.id}" value="${item.y}" style="width:54px; padding:2px 5px; font-size:11px; height:auto;">
            <span style="font-size:10.5px; color:#475569; font-weight:600;">${isSeal ? '크기:' : '폭(W):'}</span>
            <input type="number" class="form-control ctrl-w" data-id="${item.id}" value="${item.w || meta.defaultW}" min="30" max="650" style="width:54px; padding:2px 5px; font-size:11px; height:auto;">
            ${!isSeal ? `
              <span style="font-size:10.5px; color:#475569; font-weight:600;">글자:</span>
              <input type="number" class="form-control ctrl-fs" data-id="${item.id}" value="${item.fontSize || 13}" min="8" max="36" style="width:46px; padding:2px 4px; font-size:11px; height:auto;">
            ` : ''}
          </div>
        </div>
      `;
    }).join('');

    bindMarkerDragAndResizeEvents(markersLayer, controlsContainer);
    bindControlPanelEvents(markersLayer, controlsContainer);
  }

  // 모든 마커 드래그 이동 & 우측 하단 핸들 드래그 크기 조절 바인딩
  function bindMarkerDragAndResizeEvents(markersLayer, controlsContainer) {
    // 1) 마커 위치 드래그
    markersLayer.querySelectorAll('.drag-marker').forEach(marker => {
      const id = marker.getAttribute('data-id');

      marker.onmousedown = function (e) {
        if (e.target.classList.contains('marker-resize-handle') || e.target.classList.contains('marker-delete-mini')) return;
        e.preventDefault();
        selectActiveMarker(id);

        const startX = e.clientX;
        const startY = e.clientY;
        const origLeft = parseInt(marker.style.left, 10) || 0;
        const origTop = parseInt(marker.style.top, 10) || 0;

        function onMouseMove(ev) {
          const dx = ev.clientX - startX;
          const dy = ev.clientY - startY;
          const newLeft = Math.max(0, Math.min(670, origLeft + dx));
          const newTop = Math.max(0, Math.min(935, origTop + dy));

          marker.style.left = newLeft + 'px';
          marker.style.top = newTop + 'px';

          const row = controlsContainer.querySelector(`.mapping-ctrl-row[data-id="${id}"]`);
          if (row) {
            row.querySelector('.ctrl-x').value = newLeft;
            row.querySelector('.ctrl-y').value = newTop;
          }
          syncSingleItemToStorage(id, { x: newLeft, y: newTop });
        }

        function onMouseUp() {
          document.removeEventListener('mousemove', onMouseMove);
          document.removeEventListener('mouseup', onMouseUp);
        }

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
      };
    });

    // 2) 모든 마커(도장 + 텍스트/수기입력) 우측 하단 크기 조절 핸들 드래그
    markersLayer.querySelectorAll('.marker-resize-handle').forEach(handle => {
      handle.onmousedown = function (e) {
        e.preventDefault();
        e.stopPropagation();
        const id = this.getAttribute('data-resize-id');
        const marker = document.getElementById(`marker_${id}`);
        if (!marker) return;

        selectActiveMarker(id);

        const config = window.DGHEStorage.getAdminConfig();
        const item = config.templates[activeEditType].mappingItems.find(it => it.id === id);
        if (!item) return;

        const startX = e.clientX;
        const startY = e.clientY;
        const origW = parseInt(marker.style.width, 10) || item.w || 120;
        const origH = parseInt(marker.style.height, 10) || item.h || 26;
        const origFs = Number(item.fontSize) || 13;

        function onResizeMove(ev) {
          const dw = ev.clientX - startX;
          const dh = ev.clientY - startY;

          if (item.type === 'seal') {
            const delta = Math.max(dw, dh);
            const newSize = Math.max(32, Math.min(180, origW + delta));
            marker.style.width = newSize + 'px';
            marker.style.height = newSize + 'px';

            const dimLabel = marker.querySelector('.marker-dim-label');
            if (dimLabel) dimLabel.textContent = `${newSize}×${newSize}`;

            const row = controlsContainer.querySelector(`.mapping-ctrl-row[data-id="${id}"]`);
            if (row) row.querySelector('.ctrl-w').value = newSize;

            syncSingleItemToStorage(id, { w: newSize, h: newSize });
          } else {
            // 텍스트/수기입력 마커: 가로 드래그 시 가로폭(w) 조절, 세로 드래그 시 글자크기(fontSize) 및 높이(h) 조절
            const newW = Math.max(50, Math.min(640, origW + dw));
            const newFs = Math.max(9, Math.min(34, Math.round(origFs + dh * 0.25)));
            const newH = Math.max(20, Math.round(newFs * 1.8));

            marker.style.width = newW + 'px';
            marker.style.minHeight = newH + 'px';
            marker.style.fontSize = newFs + 'px';

            const badgeSpan = marker.querySelector('span');
            const meta = FIELD_CATALOG[item.fieldKey] || FIELD_CATALOG.customText;
            if (badgeSpan) {
              badgeSpan.textContent = `${meta.icon} ${item.name} (${newFs}px)`;
            }

            const row = controlsContainer.querySelector(`.mapping-ctrl-row[data-id="${id}"]`);
            if (row) {
              row.querySelector('.ctrl-w').value = newW;
              const fsInput = row.querySelector('.ctrl-fs');
              if (fsInput) fsInput.value = newFs;
            }

            syncSingleItemToStorage(id, { w: newW, h: newH, fontSize: newFs });
          }
        }

        function onResizeUp() {
          document.removeEventListener('mousemove', onResizeMove);
          document.removeEventListener('mouseup', onResizeUp);
        }

        document.addEventListener('mousemove', onResizeMove);
        document.addEventListener('mouseup', onResizeUp);
      };
    });
  }

  function bindControlPanelEvents(markersLayer, controlsContainer) {
    controlsContainer.querySelectorAll('.mapping-ctrl-row').forEach(row => {
      const id = row.getAttribute('data-id');
      row.addEventListener('click', () => selectActiveMarker(id));

      row.querySelectorAll('input').forEach(input => {
        input.addEventListener('input', function () {
          const marker = document.getElementById(`marker_${id}`);
          const enabledChk = row.querySelector('.ctrl-enabled');
          const xVal = parseInt(row.querySelector('.ctrl-x').value, 10) || 0;
          const yVal = parseInt(row.querySelector('.ctrl-y').value, 10) || 0;
          const wVal = parseInt(row.querySelector('.ctrl-w').value, 10) || 68;
          const fsInput = row.querySelector('.ctrl-fs');
          const customInput = row.querySelector('.ctrl-custom-val');

          const patch = {
            enabled: enabledChk ? enabledChk.checked : true,
            x: xVal,
            y: yVal,
            w: wVal
          };

          if (fsInput) {
            patch.fontSize = parseInt(fsInput.value, 10) || 13;
            patch.h = Math.max(20, Math.round(patch.fontSize * 1.8));
          } else {
            patch.h = wVal;
          }

          if (customInput !== null) {
            patch.customValue = customInput.value;
          }

          const updatedItem = syncSingleItemToStorage(id, patch);

          if (marker && updatedItem) {
            marker.style.left = xVal + 'px';
            marker.style.top = yVal + 'px';
            marker.style.width = wVal + 'px';
            marker.classList.toggle('d-none', !patch.enabled);

            if (updatedItem.type === 'seal') {
              marker.style.height = wVal + 'px';
              const dimLabel = marker.querySelector('.marker-dim-label');
              if (dimLabel) dimLabel.textContent = `${wVal}×${wVal}`;
            } else {
              marker.style.minHeight = patch.h + 'px';
              marker.style.fontSize = patch.fontSize + 'px';
              const meta = FIELD_CATALOG[updatedItem.fieldKey] || FIELD_CATALOG.customText;
              const badgeSpan = marker.querySelector('span');
              if (badgeSpan) badgeSpan.textContent = `${meta.icon} ${updatedItem.name} (${patch.fontSize}px)`;
              const textPreview = marker.querySelector('.marker-text-preview');
              if (textPreview && customInput !== null) {
                textPreview.textContent = customInput.value || '직접 입력 문구';
              }
            }
          }

          if (isCanvasLivePreviewMode) renderInlineLivePreview();
        });
      });
    });
  }

  function selectActiveMarker(id) {
    activeSelectedMarkerId = id;
    document.querySelectorAll('.drag-marker').forEach(m => {
      m.classList.toggle('active-marker', m.getAttribute('data-id') === id);
    });
    document.querySelectorAll('.mapping-ctrl-row').forEach(r => {
      r.classList.toggle('active-row', r.getAttribute('data-id') === id);
    });
  }

  function syncSingleItemToStorage(itemId, patch) {
    const config = window.DGHEStorage.getAdminConfig();
    const tpl = config.templates[activeEditType];
    const target = tpl.mappingItems.find(it => it.id === itemId);
    if (!target) return null;

    Object.assign(target, patch);
    tpl.mappingVerified = false;
    window.DGHEStorage.saveAdminConfig(config);
    updateVerifiedBadgeUI(false);
    return target;
  }

  function updateCanvasPreviewModeUI() {
    const btn = document.getElementById('btnToggleCanvasMode');
    const label = document.getElementById('canvasModeLabel');
    const liveLayer = document.getElementById('mappingLivePreviewLayer');
    const markersLayer = document.getElementById('mappingMarkersLayer');

    if (isCanvasLivePreviewMode) {
      renderInlineLivePreview();
      if (liveLayer) liveLayer.classList.remove('d-none');
      if (markersLayer) markersLayer.classList.add('d-none');
      if (btn) {
        btn.textContent = '🎯 마커 위치·크기 편집 모드로 돌아가기';
        btn.style.background = '#fef3c7';
        btn.style.borderColor = '#f59e0b';
        btn.style.color = '#92400e';
      }
      if (label) {
        label.textContent = '📄 실제 데이터 합성 미리보기 중';
        label.style.background = '#10b981';
        label.style.color = '#ffffff';
      }
    } else {
      if (liveLayer) liveLayer.classList.add('d-none');
      if (markersLayer) markersLayer.classList.remove('d-none');
      if (btn) {
        btn.textContent = '📄 실제 입력값 합성 미리보기 전환';
        btn.style.background = '';
        btn.style.borderColor = '';
        btn.style.color = '';
      }
      if (label) {
        label.textContent = '🎯 마커 위치·크기 편집 모드';
        label.style.background = '#f59e0b';
        label.style.color = '#111111';
      }
    }
  }

  function renderInlineLivePreview() {
    const liveLayer = document.getElementById('mappingLivePreviewLayer');
    if (!liveLayer || !window.DGHEPDFEngine) return;
    const config = window.DGHEStorage.getAdminConfig();
    const sampleApp = getVerifyTargetApplication('SAMPLE', activeEditType);
    liveLayer.innerHTML = window.DGHEPDFEngine.renderContractHTML(sampleApp, {
      isDraft: false,
      copyType: 'GAP',
      adminConfigOverride: config
    });
  }

  // -------------------------------------------------------------
  // 10. ★ [STEP 3] 만들어진 계약서 사전 검토 및 최종 확정 모달
  // -------------------------------------------------------------
  function getVerifyTargetApplication(selectedId, forceContractType) {
    const cType = forceContractType || activeEditType;
    if (selectedId && selectedId !== 'SAMPLE') {
      const realApp = window.DGHEStorage.getApplicationById(selectedId);
      if (realApp) {
        return {
          ...realApp,
          contractType: cType,
          sealImage: realApp.sealImage || SAMPLE_APPLICANT_SEAL
        };
      }
    }

    const todayStr = window.DGHEStorage.formatDate(new Date());
    const endStr = window.DGHEStorage.calculateEndDate(new Date());
    return {
      id: 'SAMPLE-VERIFY-001',
      contractType: cType,
      companyName: cType === 'COS' ? '(주)대구코스메틱연구소' : '(주)대구팜바이오',
      repName: '김대구',
      bizRegNumber: '502-81-12345',
      phoneMobile: '010-1234-5678',
      phoneOffice: '053-760-1234',
      fullAddress: '대구광역시 수성구 고모로 136 대구바이오벤처센터 3층 302호',
      contractStartDate: todayStr,
      contractEndDate: endStr,
      serialNumber: `DGHE-${cType}-2026-0001`,
      sealImage: SAMPLE_APPLICANT_SEAL,
      status: 'APPROVED'
    };
  }

  window.openMappingVerifyModal = function () {
    const modal = document.getElementById('mappingVerifyModal');
    if (!modal) return;

    const modalTitle = document.getElementById('verifyModalTitle');
    const typeLabel = activeEditType === 'MED' ? '💊 의약품 위수탁계약서' : '💄 화장품 위수탁계약서';
    if (modalTitle) {
      modalTitle.textContent = `🔍 [STEP 3] ${typeLabel} 사전 검토 및 최종 확정`;
    }

    const selectEl = document.getElementById('verifySampleDataSelect');
    if (selectEl) {
      const apps = window.DGHEStorage.getApplications();
      let opts = `<option value="SAMPLE">기본 샘플 데이터 (${activeEditType === 'MED' ? '(주)대구팜바이오' : '(주)대구코스메틱연구소'})</option>`;
      apps.forEach(a => {
        const tStr = a.contractType === 'MED' ? '의약품' : '화장품';
        opts += `<option value="${a.id}">[실제 접수건·${tStr}] ${escapeHtml(a.companyName)} (${escapeHtml(a.repName)})</option>`;
      });
      selectEl.innerHTML = opts;
      selectEl.onchange = () => renderMappingVerifyPreview();
    }

    const chkSeals = document.getElementById('chkVerifySeals');
    const chkFields = document.getElementById('chkVerifyFields');
    if (chkSeals) chkSeals.checked = false;
    if (chkFields) chkFields.checked = false;

    currentVerifyCopyType = 'GAP';
    const tabBtns = modal.querySelectorAll('.preview-tab-btn');
    tabBtns.forEach((b, idx) => b.classList.toggle('active', idx === 0));

    renderMappingVerifyPreview();
    modal.classList.remove('d-none');
  };

  window.closeMappingVerifyModal = function () {
    const modal = document.getElementById('mappingVerifyModal');
    if (modal) modal.classList.add('d-none');
  };

  window.switchVerifyCopyTab = function (copyType, btnEl) {
    currentVerifyCopyType = copyType;
    if (btnEl && btnEl.parentElement) {
      btnEl.parentElement.querySelectorAll('.preview-tab-btn').forEach(b => b.classList.remove('active'));
      btnEl.classList.add('active');
    }
    renderMappingVerifyPreview();
  };

  function renderMappingVerifyPreview() {
    const container = document.getElementById('mappingVerifyPreviewContainer');
    if (!container || !window.DGHEPDFEngine) return;

    const selectEl = document.getElementById('verifySampleDataSelect');
    const selectedId = selectEl ? selectEl.value : 'SAMPLE';
    const targetApp = getVerifyTargetApplication(selectedId, activeEditType);
    const config = window.DGHEStorage.getAdminConfig();

    const isDraft = currentVerifyCopyType === 'DRAFT';
    const copyType = isDraft ? 'SINGLE' : currentVerifyCopyType;

    container.innerHTML = window.DGHEPDFEngine.renderContractHTML(targetApp, {
      isDraft: isDraft,
      copyType: copyType,
      adminConfigOverride: config
    });
  }

  window.handleTestPrintMappedContract = function () {
    if (!window.DGHEPDFEngine) return;
    const selectEl = document.getElementById('verifySampleDataSelect');
    const selectedId = selectEl ? selectEl.value : 'SAMPLE';
    const targetApp = getVerifyTargetApplication(selectedId, activeEditType);
    const config = window.DGHEStorage.getAdminConfig();
    window.DGHEPDFEngine.exportContractPackage(targetApp, true, config);
  };

  window.handleConfirmAndSaveMapping = function () {
    const chkSeals = document.getElementById('chkVerifySeals');
    const chkFields = document.getElementById('chkVerifyFields');

    if (!chkSeals || !chkSeals.checked) {
      alert('[관인·도장 및 상하 병렬 간인 확인] 체크박스에 체크해주세요.');
      chkSeals.focus();
      return;
    }

    if (!chkFields || !chkFields.checked) {
      alert('[다중 입력사항 및 수기입력 확인] 체크박스에 체크해주세요.');
      chkFields.focus();
      return;
    }

    const config = window.DGHEStorage.getAdminConfig();
    const tpl = config.templates[activeEditType];
    tpl.mappingVerified = true;
    tpl.mappingVerifiedAt = new Date().toISOString();
    window.DGHEStorage.saveAdminConfig(config);

    const typeKor = activeEditType === 'MED' ? '의약품' : '화장품';
    window.DGHEStorage.saveFormTemplateToLibrary({
      title: `[확정완료] ${typeKor} 위수탁계약서 (${tpl.baseTemplateName || '표준양식'})`,
      templateConfig: tpl,
      institutionSealData: config.institutionSealData
    });
    window.DGHEStorage.addAuditLog(
      'TEMPLATE_MAPPING_VERIFIED',
      `[${typeKor} 위수탁계약서] 양식(${tpl.baseTemplateName}) 및 다중 마커(${tpl.mappingItems.length}개)·상하 병렬 간인 검토 확정 및 보관함 자동 등록 완료`,
      sessionStorage.getItem('dghe_admin_user') || 'admin'
    );

    closeMappingVerifyModal();
    updateVerifiedBadgeUI(true, tpl.mappingVerifiedAt);
    updateTypeSwitcherHeaders(config);
    renderSavedFormLibraryUI();
    if (isCanvasLivePreviewMode) renderInlineLivePreview();
    showAdminToast(`[${typeKor} 위수탁계약서] 사전 검토 확정 및 양식 보관함 등록이 완료되었습니다!`, 'success');
  };

  // -------------------------------------------------------------
  // 11. 감사 로그 렌더링
  // -------------------------------------------------------------
  function renderAuditLogs() {
    const logs = window.DGHEStorage.getAuditLogs();
    const tbody = document.getElementById('auditLogsTableBody');
    if (!tbody) return;

    if (logs.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:20px; color:#94a3b8;">기록된 로그가 없습니다.</td></tr>';
      return;
    }

    tbody.innerHTML = logs.map((log, idx) => {
      const dt = new Date(log.timestamp).toLocaleString('ko-KR');
      return `
        <tr>
          <td>${idx + 1}</td>
          <td><span style="font-family:monospace; font-weight:bold; color:#1e40af;">${log.action}</span></td>
          <td>${escapeHtml(log.details)}</td>
          <td>${escapeHtml(log.actor)}</td>
          <td>${dt}</td>
        </tr>
      `;
    }).join('');
  }

  function escapeHtml(text) {
    if (!text) return '';
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showAdminToast(message, type = 'info') {
    let container = document.querySelector('.toast-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 'toast-container';
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.remove();
    }, 3800);
  }

})();
