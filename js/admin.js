/**
 * 대구광역시 보건환경연구원 약품화학과 - 위수탁계약서 자동 생성 및 관리 시스템
 * 기관 담당자(관리자) 포털 비즈니스 로직 (admin.js)
 */

(function () {
  'use strict';

  // 세션 타이머 설정 (30분 = 1800초, 1분 = 60초 전 경고)
  const SESSION_DURATION = 30 * 60; // 30분
  let sessionRemaining = SESSION_DURATION;
  let sessionInterval = null;
  let currentReviewAppId = null;

  document.addEventListener('DOMContentLoaded', function () {
    checkInitialSession();
    initAdminLoginForm();
    initPasswordChangeForm();
    initNavigationTabs();
    initSealSettings();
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

        // 최초 로그인 시 비밀번호 변경 유도 팝업
        if (result.isFirstLogin) {
          openFirstLoginPasswordModal();
        }
      } else {
        alertBox.textContent = result.message;
        alertBox.classList.remove('d-none');
      }
    });
  }

  // 로그아웃
  window.handleAdminLogout = function () {
    clearInterval(sessionInterval);
    sessionStorage.removeItem('dghe_admin_logged_in');
    sessionStorage.removeItem('dghe_admin_user');
    window.location.reload();
  };

  // -------------------------------------------------------------
  // 2. 세션 타이머 (30분 타임아웃, 1분 전 연장 팝업)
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

      // 1분 전 경고 팝업 노출 (60초 남았을 때)
      if (sessionRemaining === 60) {
        openSessionWarningModal();
      }

      // 세션 만료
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
  // 3. 비밀번호 변경 (영문, 숫자, 특수문자 조합 강제)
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
    if (headerTitle) {
      headerTitle.textContent = '🔒 [필수] 초기 비밀번호 변경 안내';
    }
    const notice = document.getElementById('firstLoginNotice');
    if (notice) notice.classList.remove('d-none');
    if (modal) modal.classList.remove('d-none');
  }

  window.openPasswordModal = function () {
    const modal = document.getElementById('passwordChangeModal');
    const headerTitle = document.getElementById('pwModalTitle');
    if (headerTitle) {
      headerTitle.textContent = '관리자 비밀번호 변경';
    }
    const notice = document.getElementById('firstLoginNotice');
    if (notice) notice.classList.add('d-none');
    if (modal) modal.classList.remove('d-none');
  };

  window.closePasswordModal = function () {
    const modal = document.getElementById('passwordChangeModal');
    if (modal) modal.classList.add('d-none');
  };

  // -------------------------------------------------------------
  // 4. 네비게이션 탭 (신청 목록, 직인/양식 설정, 감사 로그)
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
        if (target === 'tabSettings') loadSealSettings();
      });
    });

    // 필터 이벤트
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

    // 카운트 통계 업데이트
    const countTotal = apps.length;
    const countPending = apps.filter(a => a.status === 'PENDING').length;
    const countApproved = apps.filter(a => a.status === 'APPROVED').length;
    const countRejected = apps.filter(a => a.status === 'REJECTED').length;

    const elTotal = document.getElementById('statTotal');
    const elPending = document.getElementById('statPending');
    const elApproved = document.getElementById('statApproved');
    const elRejected = document.getElementById('statRejected');

    if (elTotal) elTotal.textContent = countTotal;
    if (elPending) elPending.textContent = countPending;
    if (elApproved) elApproved.textContent = countApproved;
    if (elRejected) elRejected.textContent = countRejected;

    // 필터링 적용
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

      const typeLabel = a.contractType === 'MED' ? '<span style="color:#1d4ed8; font-weight:bold;">의약품</span>' : '<span style="color:#b45309; font-weight:bold;">화장품</span>';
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

    // 기본 정보 채우기
    document.getElementById('reviewCompanyName').textContent = app.companyName;
    document.getElementById('reviewRepName').textContent = app.repName;
    document.getElementById('reviewBizNumber').textContent = app.bizRegNumber;
    document.getElementById('reviewPhone').textContent = `${app.phoneMobile} (사무실: ${app.phoneOffice || '-'})`;
    document.getElementById('reviewAddress').textContent = app.fullAddress;
    document.getElementById('reviewContractPeriod').textContent = `${app.contractStartDate} ~ ${app.contractEndDate} (1년)`;

    // 상태에 따른 액션 버튼 표시
    const btnApprove = document.getElementById('btnApproveApp');
    const btnReject = document.getElementById('btnRejectApp');
    const btnDownloadFinal = document.getElementById('btnDownloadFinalFromAdmin');

    if (app.status === 'APPROVED') {
      btnApprove.classList.add('d-none');
      btnReject.classList.add('d-none');
      btnDownloadFinal.classList.remove('d-none');
    } else {
      btnApprove.classList.remove('d-none');
      btnReject.classList.remove('d-none');
      btnDownloadFinal.classList.add('d-none');
    }

    // 사업자등록증 사본 프리뷰
    const bizDocPreview = document.getElementById('reviewBizDocPreview');
    if (app.bizRegDocFile && app.bizRegDocFile.data) {
      if (app.bizRegDocFile.type.startsWith('image/')) {
        bizDocPreview.innerHTML = `<img src="${app.bizRegDocFile.data}" style="max-width:100%; max-height:260px; object-fit:contain; border:1px solid #cbd5e1; border-radius:4px;" />`;
      } else {
        bizDocPreview.innerHTML = `
          <div style="padding:16px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px;">
            📄 <strong>첨부된 PDF 문서:</strong> ${app.bizRegDocFile.name}
            <div style="margin-top:8px;">
              <a href="${app.bizRegDocFile.data}" target="_blank" class="btn btn-outline" style="font-size:12px; padding:4px 10px;">새 창에서 열기</a>
            </div>
          </div>
        `;
      }
    } else {
      bizDocPreview.innerHTML = '<span style="color:#94a3b8;">첨부된 사본 없음</span>';
    }

    // 대표자 도장 프리뷰
    const sealPreview = document.getElementById('reviewSealPreview');
    if (app.sealImage) {
      sealPreview.innerHTML = `<img src="${app.sealImage}" style="width:70px; height:70px; object-fit:contain; border:1px solid #e2e8f0; border-radius:4px;" />`;
    } else {
      sealPreview.innerHTML = '<span style="color:#94a3b8;">미등록</span>';
    }

    // 계약서 라이브 뷰어
    const contractViewer = document.getElementById('reviewContractViewer');
    if (window.DGHEPDFEngine && contractViewer) {
      contractViewer.innerHTML = window.DGHEPDFEngine.renderContractHTML(app, {
        isDraft: (app.status !== 'APPROVED'),
        copyType: 'GAP'
      });
    }

    modal.classList.remove('d-none');
  };

  window.closeReviewModal = function () {
    const modal = document.getElementById('reviewModal');
    if (modal) modal.classList.add('d-none');
  };

  // 승인 처리 (문서 진위확인 일련번호 각인 및 2부 복본 & 간인 자동 생성)
  window.handleApproveCurrent = function () {
    if (!currentReviewAppId) return;

    const conf = confirm(
      '해당 신청 건을 승인하시겠습니까?\n\n- 승인 즉시 진위확인용 일련번호(DGHE-...)가 자동 부여됩니다.\n- 기관장 직인 날인 및 2부 복본(갑/을)과 디지털 간인이 생성됩니다.'
    );
    if (!conf) return;

    const res = window.DGHEStorage.approveApplication(currentReviewAppId);
    if (res.success) {
      showAdminToast(`승인 완료되었습니다! 일련번호: [${res.application.serialNumber}]`, 'success');
      closeReviewModal();
      renderDashboard();
    } else {
      alert(res.message);
    }
  };

  // 반려 모달 열기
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

  // 반려 처리 실행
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

  // 관리자 화면에서 최종본 바로 인쇄/다운로드
  window.handleDownloadFinalFromReview = function () {
    if (!currentReviewAppId) return;
    const app = window.DGHEStorage.getApplicationById(currentReviewAppId);
    if (app && window.DGHEPDFEngine) {
      window.DGHEPDFEngine.exportContractPackage(app, true);
    }
  };

  // -------------------------------------------------------------
  // 7. 기관장 직인 및 양식 좌표 설정
  // -------------------------------------------------------------
  function initSealSettings() {
    const sealUpload = document.getElementById('sealImageUpload');
    if (sealUpload) {
      sealUpload.addEventListener('change', function (e) {
        const file = e.target.files[0];
        if (file) {
          const reader = new FileReader();
          reader.onload = function (evt) {
            const base64 = evt.target.result;
            const config = window.DGHEStorage.getAdminConfig();
            config.institutionSealData = base64;
            window.DGHEStorage.saveAdminConfig(config);

            const imgPreview = document.getElementById('settingSealPreview');
            if (imgPreview) imgPreview.src = base64;
            showAdminToast('새로운 기관장 직인이 저장되었습니다.', 'success');
          };
          reader.readAsDataURL(file);
        }
      });
    }
  }

  function loadSealSettings() {
    const config = window.DGHEStorage.getAdminConfig();
    const imgPreview = document.getElementById('settingSealPreview');
    if (imgPreview) {
      imgPreview.src = config.institutionSealData || 'assets/default_seal.png';
    }
  }

  // -------------------------------------------------------------
  // 8. 감사 로그 (Audit Logs) 렌더링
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

  // 유틸리티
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
    }, 3500);
  }

})();
