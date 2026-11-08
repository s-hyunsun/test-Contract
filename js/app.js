/**
 * 대구광역시 보건환경연구원 약품화학과 - 위수탁계약서 자동 생성 및 관리 시스템
 * 민원인(신청자) 포털 애플리케이션 로직 (app.js)
 * PRD v1.49 - 2단계 주소 확인 UX 및 임시 상태(tempAddress) 관리 엄격 구현
 */

(function () {
  'use strict';

  // 상태 관리 객체 (State)
  const state = {
    currentStep: 1,
    contractType: 'MED', // 'MED' (의약품) or 'COS' (화장품)
    tempAddress: '',     // ★ PRD 3.3 핵심: 다음 우편번호 선택 후 확정 전 임시 주소
    baseAddress: '',     // 확정된 기본 주소
    bizRegDocFile: null,
    sealImage: null,
    extraDocFile: null,
    draftApp: null,
    editingAppId: null   // 반려 후 재신청 시 기존 ID 보존
  };

  // DOM 로드 후 초기화
  document.addEventListener('DOMContentLoaded', function () {
    initContractTypeSelection();
    initAddressModalLogic();
    initFileUploads();
    initPhoneFormatting();
    initTabNavigation();
    initTrackingQuery();
  });

  // -------------------------------------------------------------
  // 1. 탭 네비게이션 (신청서 작성 vs 신청 결과 조회)
  // -------------------------------------------------------------
  function initTabNavigation() {
    const tabApply = document.getElementById('tabApply');
    const tabCheck = document.getElementById('tabCheck');
    const viewApply = document.getElementById('viewApply');
    const viewCheck = document.getElementById('viewCheck');

    if (tabApply && tabCheck) {
      tabApply.addEventListener('click', function () {
        tabApply.classList.add('active');
        tabCheck.classList.remove('active');
        viewApply.classList.remove('d-none');
        viewCheck.classList.add('d-none');
      });

      tabCheck.addEventListener('click', function () {
        tabCheck.classList.add('active');
        tabApply.classList.remove('active');
        viewCheck.classList.remove('d-none');
        viewApply.classList.add('d-none');
      });
    }
  }

  // -------------------------------------------------------------
  // 2. 계약 유형 선택 카드 라디오
  // -------------------------------------------------------------
  function initContractTypeSelection() {
    const cards = document.querySelectorAll('.contract-type-card');
    cards.forEach(card => {
      card.addEventListener('click', function () {
        cards.forEach(c => c.classList.remove('selected'));
        this.classList.add('selected');
        const radio = this.querySelector('input[type="radio"]');
        if (radio) {
          radio.checked = true;
          state.contractType = radio.value;
        }
      });
    });
  }

  // -------------------------------------------------------------
  // 3. ★ PRD 3.3 핵심: 2단계 주소 확인 UX & tempAddress 분리 구현
  // -------------------------------------------------------------
  function initAddressModalLogic() {
    const btnOpenAddress = document.getElementById('btnOpenAddress');
    const addressModal = document.getElementById('addressModal');
    const btnCloseAddressModal = document.getElementById('btnCloseAddressModal');
    const daumPostcodeWrap = document.getElementById('daumPostcodeWrap');
    const tempAddressDisplayWrap = document.getElementById('tempAddressDisplayWrap');
    const tempAddressText = document.getElementById('tempAddressText');
    const btnUseThisAddress = document.getElementById('btnUseThisAddress');
    const btnReselectAddress = document.getElementById('btnReselectAddress');
    
    const inputBaseAddress = document.getElementById('baseAddress');
    const inputDetailAddress = document.getElementById('detailAddress');
    const inputBuildingFloor = document.getElementById('buildingFloor');
    const chkAddressConfirm = document.getElementById('chkAddressConfirm');
    const fullAddressPreview = document.getElementById('fullAddressPreview');

    if (!btnOpenAddress || !addressModal) return;

    // 주소 검색 모달 열기
    btnOpenAddress.addEventListener('click', function () {
      openAddressSearch();
    });

    // 닫기 버튼
    if (btnCloseAddressModal) {
      btnCloseAddressModal.addEventListener('click', function () {
        addressModal.classList.add('d-none');
      });
    }

    // 다시 검색하기 버튼
    if (btnReselectAddress) {
      btnReselectAddress.addEventListener('click', function () {
        state.tempAddress = '';
        renderAddressModalStep1();
      });
    }

    // 2단계: [이 주소 사용하기(복사)] 버튼 클릭 이벤트
    if (btnUseThisAddress) {
      btnUseThisAddress.addEventListener('click', function () {
        if (!state.tempAddress) {
          alert('선택된 주소가 없습니다. 검색 목록에서 주소를 먼저 클릭해주세요.');
          return;
        }

        // 3단계 반영: tempAddress의 값을 baseAddress로 이전
        state.baseAddress = state.tempAddress;
        inputBaseAddress.value = state.baseAddress;

        // 모달 닫기
        addressModal.classList.add('d-none');

        // 세부 주소 입력칸 활성화 및 focus 이동
        inputDetailAddress.disabled = false;
        inputBuildingFloor.disabled = false;
        inputDetailAddress.focus();

        updateFullAddressPreview();
        showToast('주소가 반영되었습니다. 상세 건물 및 동/호수를 입력해주세요.', 'success');
      });
    }

    // 세부 주소 입력 시 최종 주소 텍스트 실시간 갱신
    [inputDetailAddress, inputBuildingFloor].forEach(el => {
      if (el) {
        el.addEventListener('input', updateFullAddressPreview);
      }
    });

    function updateFullAddressPreview() {
      const full = `${inputBaseAddress.value || ''} ${inputDetailAddress.value || ''} ${inputBuildingFloor.value || ''}`.trim();
      if (fullAddressPreview) {
        fullAddressPreview.textContent = full || '(주소를 검색하고 상세 주소를 입력해주세요)';
      }
    }

    function openAddressSearch() {
      state.tempAddress = '';
      addressModal.classList.remove('d-none');
      renderAddressModalStep1();
    }

    // 1단계 화면: Daum Postcode API 임베드
    function renderAddressModalStep1() {
      tempAddressDisplayWrap.classList.add('d-none');
      daumPostcodeWrap.classList.remove('d-none');
      daumPostcodeWrap.innerHTML = '';

      if (window.daum && window.daum.Postcode) {
        new daum.Postcode({
          oncomplete: function (data) {
            // 도로명 주소 우선, 없으면 지번 주소
            let fullRoadAddr = data.roadAddress || data.jibunAddress;
            let extraRoadAddr = '';

            if (data.bname !== '' && /[동|로|가]$/g.test(data.bname)) {
              extraRoadAddr += data.bname;
            }
            if (data.buildingName !== '' && data.apartment === 'Y') {
              extraRoadAddr += (extraRoadAddr !== '' ? ', ' + data.buildingName : data.buildingName);
            }
            if (extraRoadAddr !== '') {
              fullRoadAddr += ' (' + extraRoadAddr + ')';
            }

            // [🚨 개발팀 최우선 전달 지침 준수: 검색된 주소를 바로 baseAddress에 넣지 말고 tempAddress에 먼저 보관]
            state.tempAddress = fullRoadAddr;
            
            // 2단계 확인 화면으로 전환
            renderAddressModalStep2(fullRoadAddr);
          },
          width: '100%',
          height: '420px'
        }).embed(daumPostcodeWrap);
      } else {
        // 네트워크 오프라인 또는 CDN 로드 실패 대비 폴백 UI
        daumPostcodeWrap.innerHTML = `
          <div style="padding:20px; text-align:center;">
            <p style="color:#d32f2f; margin-bottom:12px;">우편번호 서비스 연결 중이거나 오프라인 환경입니다.</p>
            <div style="display:flex; gap:8px; max-width:400px; margin:0 auto;">
              <input type="text" id="offlineAddrInput" class="form-control" placeholder="직접 주소 입력 (예: 대구광역시 수성구 고모로 136)" />
              <button type="button" class="btn btn-primary" id="btnOfflineAddrSelect">선택</button>
            </div>
          </div>
        `;
        document.getElementById('btnOfflineAddrSelect').onclick = function () {
          const val = document.getElementById('offlineAddrInput').value.trim();
          if (val) {
            state.tempAddress = val;
            renderAddressModalStep2(val);
          }
        };
      }
    }

    // 2단계 명시적 확인 화면 (우편번호 숨기고 큰 [이 주소 사용하기] 버튼 노출)
    function renderAddressModalStep2(selectedAddr) {
      daumPostcodeWrap.classList.add('d-none');
      tempAddressDisplayWrap.classList.remove('d-none');
      tempAddressText.textContent = selectedAddr;

      // tempAddress가 있으면 버튼 활성화
      if (selectedAddr) {
        btnUseThisAddress.disabled = false;
        btnUseThisAddress.focus();
      } else {
        btnUseThisAddress.disabled = true;
      }
    }
  }

  // -------------------------------------------------------------
  // 4. 서류 및 도장 업로드 (이미지 투명화 지원)
  // -------------------------------------------------------------
  function initFileUploads() {
    // 사업자등록증
    const fileBizDoc = document.getElementById('fileBizDoc');
    const bizDocPreview = document.getElementById('bizDocPreview');
    const bizDocName = document.getElementById('bizDocName');

    if (fileBizDoc) {
      fileBizDoc.addEventListener('change', function (e) {
        const file = e.target.files[0];
        if (file) {
          bizDocName.textContent = `선택된 파일: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
          bizDocPreview.classList.remove('d-none');
          readFileAsBase64(file, function (dataUri) {
            state.bizRegDocFile = {
              name: file.name,
              type: file.type,
              data: dataUri
            };
          });
        }
      });
    }

    // 대표자 실물 도장 이미지 (배경 투명화 처리)
    const fileSealImg = document.getElementById('fileSealImg');
    const sealPreviewWrap = document.getElementById('sealPreviewWrap');
    const sealImgPreview = document.getElementById('sealImgPreview');
    const sealFileName = document.getElementById('sealFileName');

    if (fileSealImg) {
      fileSealImg.addEventListener('change', function (e) {
        const file = e.target.files[0];
        if (file) {
          sealFileName.textContent = `도장 파일: ${file.name}`;
          sealPreviewWrap.classList.remove('d-none');
          processSealImageTransparent(file, function (transparentDataUri) {
            state.sealImage = transparentDataUri;
            sealImgPreview.src = transparentDataUri;
          });
        }
      });
    }

    // 기타 서류
    const fileExtraDoc = document.getElementById('fileExtraDoc');
    const extraDocName = document.getElementById('extraDocName');
    if (fileExtraDoc) {
      fileExtraDoc.addEventListener('change', function (e) {
        const file = e.target.files[0];
        if (file) {
          extraDocName.textContent = `기타 서류: ${file.name}`;
          readFileAsBase64(file, function (dataUri) {
            state.extraDocFile = {
              name: file.name,
              type: file.type,
              data: dataUri
            };
          });
        }
      });
    }
  }

  // 도장 이미지 흰색 배경 투명화 처리 (Canvas)
  function processSealImageTransparent(file, callback) {
    const reader = new FileReader();
    reader.onload = function (e) {
      const img = new Image();
      img.onload = function () {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);

        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imgData.data;

        // 흰색 또는 매우 밝은 배경 픽셀 투명화
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          if (r > 215 && g > 215 && b > 215) {
            data[i + 3] = 0; // alpha to 0
          }
        }
        ctx.putImageData(imgData, 0, 0);
        callback(canvas.toDataURL('image/png'));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  function readFileAsBase64(file, callback) {
    const reader = new FileReader();
    reader.onload = function (e) {
      callback(e.target.result);
    };
    reader.readAsDataURL(file);
  }

  // -------------------------------------------------------------
  // 5. 사업자번호 및 전화번호 자동 포맷팅
  // -------------------------------------------------------------
  function initPhoneFormatting() {
    const inputBiz = document.getElementById('bizRegNumber');
    const inputOffice = document.getElementById('phoneOffice');
    const inputMobile = document.getElementById('phoneMobile');

    if (inputBiz) {
      inputBiz.addEventListener('input', function (e) {
        let val = e.target.value.replace(/[^0-9]/g, '');
        if (val.length > 10) val = val.substring(0, 10);
        if (val.length <= 3) {
          e.target.value = val;
        } else if (val.length <= 5) {
          e.target.value = `${val.substring(0, 3)}-${val.substring(3)}`;
        } else {
          e.target.value = `${val.substring(0, 3)}-${val.substring(3, 5)}-${val.substring(5)}`;
        }
      });
    }

    if (inputMobile) {
      inputMobile.addEventListener('input', function (e) {
        let val = e.target.value.replace(/[^0-9]/g, '');
        if (val.length > 11) val = val.substring(0, 11);
        if (val.length === 11) {
          e.target.value = `${val.substring(0, 3)}-${val.substring(3, 7)}-${val.substring(7)}`;
        } else if (val.length === 10) {
          e.target.value = `${val.substring(0, 3)}-${val.substring(3, 6)}-${val.substring(6)}`;
        } else {
          e.target.value = val;
        }
      });
    }
  }

  // -------------------------------------------------------------
  // 6. 가본(Draft) 생성 및 미리보기 모달
  // -------------------------------------------------------------
  window.handleGenerateDraft = function () {
    // 1) 개인정보 동의 확인
    const chkPrivacy = document.getElementById('chkPrivacy');
    if (!chkPrivacy || !chkPrivacy.checked) {
      alert('개인정보 수집 및 이용 동의에 체크해주세요.');
      chkPrivacy.focus();
      return;
    }

    // 2) 폼 필드 유효성 검사
    const repName = document.getElementById('repName').value.trim();
    const companyName = document.getElementById('companyName').value.trim();
    const phoneOffice = document.getElementById('phoneOffice').value.trim();
    const phoneMobile = document.getElementById('phoneMobile').value.trim();
    const bizRegNumber = document.getElementById('bizRegNumber').value.trim();
    const baseAddress = document.getElementById('baseAddress').value.trim();
    const detailAddress = document.getElementById('detailAddress').value.trim();
    const buildingFloor = document.getElementById('buildingFloor').value.trim();
    const chkAddressConfirm = document.getElementById('chkAddressConfirm');
    const chkSealResponsibility = document.getElementById('chkSealResponsibility');

    if (!repName) return warnRequired('대표사업자 이름');
    if (!companyName) return warnRequired('상호명(회사명)');
    if (!phoneMobile) return warnRequired('대표자 핸드폰 번호');
    if (!bizRegNumber || bizRegNumber.replace(/[^0-9]/g, '').length !== 10) {
      alert('올바른 10자리 사업자등록번호를 입력해주세요.');
      document.getElementById('bizRegNumber').focus();
      return;
    }
    if (!baseAddress) {
      alert('사업장 소재지 [주소 검색] 버튼을 눌러 기본 주소를 먼저 선택해주세요.');
      document.getElementById('btnOpenAddress').focus();
      return;
    }
    if (!detailAddress) return warnRequired('세부 주소(상세 건물/동명)');

    if (!chkAddressConfirm || !chkAddressConfirm.checked) {
      alert('주소 최종 확인 체크박스에 동의해주세요.');
      chkAddressConfirm.focus();
      return;
    }

    if (!state.bizRegDocFile) {
      alert('사업자등록증 사본 파일을 필수로 첨부해주세요.');
      document.getElementById('fileBizDoc').focus();
      return;
    }

    if (!state.sealImage) {
      alert('대표자 실물 도장 이미지를 필수로 첨부해주세요.');
      document.getElementById('fileSealImg').focus();
      return;
    }

    if (!chkSealResponsibility || !chkSealResponsibility.checked) {
      alert('도장 업로드 책임 고지 및 서류 최종 확인에 동의해주세요.');
      chkSealResponsibility.focus();
      return;
    }

    const todayStr = window.DGHEStorage.formatDate(new Date());
    const endStr = window.DGHEStorage.calculateEndDate(new Date());

    state.draftApp = {
      id: state.editingAppId || null,
      contractType: state.contractType,
      repName: repName,
      companyName: companyName,
      phoneOffice: phoneOffice,
      phoneMobile: phoneMobile,
      bizRegNumber: bizRegNumber,
      baseAddress: baseAddress,
      detailAddress: detailAddress,
      buildingFloor: buildingFloor,
      fullAddress: `${baseAddress} ${detailAddress} ${buildingFloor}`.trim(),
      bizRegDocFile: state.bizRegDocFile,
      sealImage: state.sealImage,
      extraDocFile: state.extraDocFile,
      contractStartDate: todayStr,
      contractEndDate: endStr,
      status: 'PENDING'
    };

    // 가본 계약서 렌더링
    const draftModal = document.getElementById('draftModal');
    const draftPreviewContainer = document.getElementById('draftPreviewContainer');
    if (window.DGHEPDFEngine && draftPreviewContainer) {
      draftPreviewContainer.innerHTML = window.DGHEPDFEngine.renderContractHTML(state.draftApp, { isDraft: true });
    }
    draftModal.classList.remove('d-none');
  };

  function warnRequired(fieldName) {
    alert(`[${fieldName}] 항목을 반드시 입력해주세요.`);
  }

  window.closeDraftModal = function () {
    const draftModal = document.getElementById('draftModal');
    if (draftModal) draftModal.classList.add('d-none');
  };

  // -------------------------------------------------------------
  // 7. 가본 확인 후 최종 신청서 제출
  // -------------------------------------------------------------
  window.handleSubmitFinalApplication = function () {
    const chkDraftConfirm = document.getElementById('chkDraftConfirm');
    if (!chkDraftConfirm || !chkDraftConfirm.checked) {
      alert('가본 계약서의 기재 내용을 최종 확인하셨는지 체크박스에 동의해주세요.');
      chkDraftConfirm.focus();
      return;
    }

    if (!state.draftApp) {
      alert('신청 데이터가 올바르지 않습니다.');
      return;
    }

    const saved = window.DGHEStorage.submitApplication(state.draftApp);
    window.closeDraftModal();

    // 완료 화면 표시
    showSubmissionSuccessModal(saved);
  };

  function showSubmissionSuccessModal(app) {
    const modal = document.getElementById('successModal');
    const receiptNo = document.getElementById('receiptNo');
    const receiptCompany = document.getElementById('receiptCompany');
    const receiptDate = document.getElementById('receiptDate');

    if (receiptNo) receiptNo.textContent = app.id;
    if (receiptCompany) receiptCompany.textContent = `${app.companyName} (${app.repName} 대표)`;
    if (receiptDate) receiptDate.textContent = app.submittedAt ? new Date(app.submittedAt).toLocaleString('ko-KR') : '';

    if (modal) modal.classList.remove('d-none');
  }

  window.closeSuccessModalAndReset = function () {
    const modal = document.getElementById('successModal');
    if (modal) modal.classList.add('d-none');
    window.location.reload();
  };

  // -------------------------------------------------------------
  // 8. 신청 결과 조회 및 반려 시 Pre-fill 재신청
  // -------------------------------------------------------------
  function initTrackingQuery() {
    const btnSearchStatus = document.getElementById('btnSearchStatus');
    const searchBizNumber = document.getElementById('searchBizNumber');
    const searchMobilePhone = document.getElementById('searchMobilePhone');
    const searchResultArea = document.getElementById('searchResultArea');

    if (btnSearchStatus) {
      btnSearchStatus.addEventListener('click', function () {
        const biz = searchBizNumber.value.trim();
        const phone = searchMobilePhone.value.trim();

        if (!biz || !phone) {
          alert('사업자등록번호와 휴대폰 번호를 모두 입력해주세요.');
          return;
        }

        const app = window.DGHEStorage.findApplication(biz, phone);
        if (!app) {
          searchResultArea.innerHTML = `
            <div class="card text-center" style="padding:40px; color:#6b7280;">
              <p style="font-size:16px; margin-bottom:8px;">일치하는 신청 내역을 찾을 수 없습니다.</p>
              <p style="font-size:13px;">입력하신 사업자등록번호와 휴대전화번호를 다시 확인해주세요.</p>
            </div>
          `;
          searchResultArea.classList.remove('d-none');
          return;
        }

        renderTrackingResult(app);
      });
    }

    function renderTrackingResult(app) {
      searchResultArea.classList.remove('d-none');
      const isPending = app.status === 'PENDING';
      const isApproved = app.status === 'APPROVED';
      const isRejected = app.status === 'REJECTED';
      const isAlreadyIssued = !!(isApproved && app.isDownloaded);

      let statusBadge = '';
      if (isPending) statusBadge = '<span class="badge badge-pending">심사 대기중</span>';
      else if (isAlreadyIssued) statusBadge = '<span class="badge badge-approved" style="background:#dbeafe; color:#1e40af;">발급 완료 (수령 완료된 서류)</span>';
      else if (isApproved) statusBadge = '<span class="badge badge-approved">승인 완료 (미발급 · 1회 다운로드 가능)</span>';
      else if (isRejected) statusBadge = '<span class="badge badge-rejected">보완/반려됨</span>';

      const issuedTimeText = app.downloadedAt ? new Date(app.downloadedAt).toLocaleString('ko-KR') : '';

      searchResultArea.innerHTML = `
        <div class="card" style="border-top: 4px solid var(--primary);">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">
            <h3 style="font-size:18px; color:var(--primary); font-weight:bold;">
              [${app.contractType === 'MED' ? '의약품' : '화장품'}] ${app.companyName} 신청 내역
            </h3>
            <div>${statusBadge}</div>
          </div>

          <table class="contract-table">
            <tr>
              <th style="width:25%;">접수번호</th>
              <td>${app.id}</td>
              <th style="width:25%;">신청일시</th>
              <td>${new Date(app.submittedAt).toLocaleString('ko-KR')}</td>
            </tr>
            <tr>
              <th>대표자명</th>
              <td>${app.repName}</td>
              <th>사업자등록번호</th>
              <td>${app.bizRegNumber}</td>
            </tr>
            <tr>
              <th>사업장 소재지</th>
              <td colspan="3">${app.fullAddress}</td>
            </tr>
            ${isApproved ? `
              <tr style="background:#f0fdf4;">
                <th style="color:#15803d;">공식 일련번호</th>
                <td colspan="3" style="font-weight:bold; color:#15803d; font-size:15px;">
                  ${app.serialNumber} (대구광역시보건환경연구원 직인 및 간인 완료)
                </td>
              </tr>
            ` : ''}
            ${isAlreadyIssued ? `
              <tr style="background:#eff6ff;">
                <th style="color:#1e40af;">발급 상태 안내</th>
                <td colspan="3" style="color:#1e3a8a; font-weight:bold; font-size:14px;">
                  📌 본 위수탁계약서는 이미 발급(다운로드 및 인쇄)이 완료된 서류입니다.
                  <div style="font-size:12.5px; color:#475569; font-weight:normal; margin-top:4px;">
                    • 최종 위수탁계약서(위탁자 보관용)는 보안상 1회만 발급·인쇄가 가능하므로 추가 다운로드가 제공되지 않습니다.${issuedTimeText ? ` (발급일시: ${issuedTimeText})` : ''}
                  </div>
                </td>
              </tr>
            ` : ''}
            ${isRejected ? `
              <tr style="background:#fef2f2;">
                <th style="color:#b91c1c;">반려 사유</th>
                <td colspan="3" style="color:#b91c1c; font-weight:bold;">
                  ${app.rejectReason}
                </td>
              </tr>
            ` : ''}
          </table>

          ${(isApproved && !isAlreadyIssued) ? `
            <div style="margin-top:14px; background:#fffbeb; border:1px solid #fde68a; border-radius:6px; padding:12px 16px; font-size:13px; color:#92400e;">
              <strong>⚠️ [발급 전 필수 안내]</strong> 최종 계약서는 <strong>위탁자 보관용</strong>이 발급되며, 암호(사업자등록번호 끝 4자리) 입력 후 <strong>1회만 인쇄(다운로드)</strong>하실 수 있습니다. 발급 완료 후에는 반복해서 다운로드할 수 없습니다.
            </div>
          ` : ''}

          <div style="margin-top:20px; display:flex; justify-content:flex-end; gap:10px;">
            ${(isApproved && !isAlreadyIssued) ? `
              <button class="btn btn-success btn-lg" onclick="handleDownloadFinalContract('${app.id}')">
                🔒 최종 계약서 (위탁자 보관용) 열기 / 다운로드 (1회 한정)
              </button>
            ` : ''}
            ${isRejected ? `
              <button class="btn btn-primary btn-lg" onclick="handlePreFillReapply('${app.id}')">
                수정 후 재신청하기 (기존 입력 내용 불러오기)
              </button>
            ` : ''}
            ${isPending ? `
              <button class="btn btn-outline" onclick="handlePreviewDraftOnly('${app.id}')">
                제출 가본 계약서 미리보기
              </button>
            ` : ''}
          </div>
        </div>
      `;
    }
    window.__refreshCivilianTrackingResult = renderTrackingResult;
  }

  // -------------------------------------------------------------
  // 9. 승인 완료 건 다운로드 & 암호(사업자등록번호 끝 4자리) 입력 검증 팝업
  // -------------------------------------------------------------
  window.handleDownloadFinalContract = function (appId) {
    const app = window.DGHEStorage.getApplicationById(appId);
    if (!app) return;

    if (app.isDownloaded) {
      alert('이미 발급(다운로드)이 완료된 서류입니다. 최종 계약서는 1회만 다운로드할 수 있습니다.');
      if (window.__refreshCivilianTrackingResult) window.__refreshCivilianTrackingResult(app);
      return;
    }

    const pwModal = document.getElementById('passwordNoticeModal');
    const pwInput = document.getElementById('inputContractPassword');
    const pwErr = document.getElementById('pwdErrorMsg');

    // 끝 4자리 추출 (화면에 표시하지 않고 검증에만 사용)
    const cleanBiz = (app.bizRegNumber || '').replace(/[^0-9]/g, '');
    const expectedLast4 = cleanBiz.slice(-4);

    if (pwInput) {
      pwInput.value = '';
      pwInput.onkeydown = function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          document.getElementById('btnProceedDownload').click();
        }
      };
    }
    if (pwErr) pwErr.classList.add('d-none');

    // 모달 표시 및 입력창 포커스
    pwModal.classList.remove('d-none');
    setTimeout(() => {
      if (pwInput) pwInput.focus();
    }, 100);

    // 확인 버튼 클릭 시 4자리 암호 검증 후 위탁자 보관용(EUL) 1회 한정 오픈
    document.getElementById('btnProceedDownload').onclick = function () {
      const entered = pwInput ? pwInput.value.trim() : '';
      if (!entered || entered !== expectedLast4) {
        if (pwErr) pwErr.classList.remove('d-none');
        if (pwInput) {
          pwInput.value = '';
          pwInput.focus();
        }
        return;
      }

      if (pwErr) pwErr.classList.add('d-none');

      // 위탁자 보관용(기존 [을]지)만 열기/다운로드 실행
      const opened = window.DGHEPDFEngine.exportContractPackage(app, false, null, { civilianOnlyEul: true });
      if (opened !== false) {
        pwModal.classList.add('d-none');
        const updatedApp = window.DGHEStorage.markApplicationDownloaded(app.id) || app;
        if (window.__refreshCivilianTrackingResult) {
          window.__refreshCivilianTrackingResult(updatedApp);
        }
        showToast('암호가 확인되어 위탁자 보관용 최종 계약서가 발급되었습니다. (1회 발급 완료)', 'success');
      }
    };
  };

  // -------------------------------------------------------------
  // 10. 반려 건 Pre-fill 재신청 (기존 데이터 복원)
  // -------------------------------------------------------------
  window.handlePreFillReapply = function (appId) {
    const app = window.DGHEStorage.getApplicationById(appId);
    if (!app) return;

    if (!confirm('기존에 입력하신 정보를 신청 폼으로 불러와 수정하시겠습니까?')) return;

    // 탭을 '신청하기'로 전환
    document.getElementById('tabApply').click();

    // 상태 저장
    state.editingAppId = app.id;
    state.contractType = app.contractType;
    state.baseAddress = app.baseAddress;
    state.bizRegDocFile = app.bizRegDocFile;
    state.sealImage = app.sealImage;
    state.extraDocFile = app.extraDocFile;

    // 계약 유형 라디오 복원
    const radio = document.querySelector(`input[name="contractType"][value="${app.contractType}"]`);
    if (radio) {
      radio.checked = true;
      document.querySelectorAll('.contract-type-card').forEach(c => c.classList.remove('selected'));
      radio.closest('.contract-type-card').classList.add('selected');
    }

    // 폼 값 복원
    document.getElementById('repName').value = app.repName || '';
    document.getElementById('companyName').value = app.companyName || '';
    document.getElementById('phoneOffice').value = app.phoneOffice || '';
    document.getElementById('phoneMobile').value = app.phoneMobile || '';
    document.getElementById('bizRegNumber').value = app.bizRegNumber || '';
    document.getElementById('baseAddress').value = app.baseAddress || '';
    document.getElementById('detailAddress').value = app.detailAddress || '';
    document.getElementById('buildingFloor').value = app.buildingFloor || '';

    // 세부 주소 활성화
    document.getElementById('detailAddress').disabled = false;
    document.getElementById('buildingFloor').disabled = false;

    // 도장 프리뷰 복원
    if (app.sealImage) {
      const sealPreviewWrap = document.getElementById('sealPreviewWrap');
      const sealImgPreview = document.getElementById('sealImgPreview');
      sealPreviewWrap.classList.remove('d-none');
      sealImgPreview.src = app.sealImage;
    }

    showToast('기존 신청 정보가 입력 폼에 성공적으로 복원되었습니다. 수정 후 다시 제출해주세요.', 'success');
  };

  window.handlePreviewDraftOnly = function (appId) {
    const app = window.DGHEStorage.getApplicationById(appId);
    if (!app) return;
    const draftModal = document.getElementById('draftModal');
    const draftPreviewContainer = document.getElementById('draftPreviewContainer');
    if (window.DGHEPDFEngine && draftPreviewContainer) {
      draftPreviewContainer.innerHTML = window.DGHEPDFEngine.renderContractHTML(app, { isDraft: true });
    }
    draftModal.classList.remove('d-none');
  };

  // 토스트 메시지
  function showToast(message, type = 'info') {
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
