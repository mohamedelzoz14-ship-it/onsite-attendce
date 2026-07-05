/**
 * employeeDialogs.js
 * Two small self-contained forms for the admin's Employees screen:
 * adding a new roster entry, and marking one resigned/transferred. Same
 * inline-styled approach as the other dialogs — no new CSS file needed.
 */

/**
 * @returns {Promise<{name:string, startDate:string} | null>}
 */
export function openAddEmployeeDialog() {
  return new Promise((resolve) => {
    const today = new Date().toISOString().slice(0, 10);

    const overlay = document.createElement("div");
    overlay.style.cssText =
      "position:fixed; inset:0; background:rgba(10,10,10,0.45); display:flex; align-items:center; justify-content:center; z-index:1000;";

    const box = document.createElement("div");
    box.style.cssText =
      "background:var(--white); border-radius:var(--radius-lg); padding:28px; max-width:340px; width:90%; box-shadow:var(--shadow-lg); font-family:inherit;";

    box.innerHTML = `
      <h3 style="font-size:16px; font-weight:700; margin-bottom:16px;">Add employee</h3>
      <label style="display:block; font-size:12.5px; font-weight:600; margin-bottom:6px;">Full name</label>
      <input type="text" data-name placeholder="e.g. Amira Hassan" style="width:100%; padding:10px 12px; border:1px solid var(--gray-200); border-radius:var(--radius-sm); font-size:14px; margin-bottom:6px; font-family:inherit;">
      <p data-error style="display:none; font-size:12px; color:var(--red); margin-bottom:10px;">Enter a name (at least 2 characters).</p>

      <label style="display:block; font-size:12.5px; font-weight:600; margin-bottom:6px; margin-top:8px;">Start date</label>
      <input type="date" data-start-date value="${today}" style="width:100%; padding:10px 12px; border:1px solid var(--gray-200); border-radius:var(--radius-sm); font-size:14px; margin-bottom:6px; font-family:inherit;">
      <p style="font-size:11.5px; color:var(--gray-500); margin-bottom:6px;">Set a future date to add someone before their actual first day — they won't count as scheduled until then.</p>

      <div style="display:flex; gap:10px; margin-top:16px;">
        <button data-cancel style="flex:1; padding:10px; border-radius:var(--radius-sm); border:1px solid var(--gray-200); background:var(--white); font-weight:600; font-size:13.5px; cursor:pointer;">Cancel</button>
        <button data-submit style="flex:1; padding:10px; border-radius:var(--radius-sm); border:none; background:var(--black); color:var(--white); font-weight:600; font-size:13.5px; cursor:pointer;">Add</button>
      </div>
    `;

    overlay.appendChild(box);
    document.body.appendChild(overlay);

    function close(value) {
      document.body.removeChild(overlay);
      resolve(value);
    }

    box.querySelector("[data-cancel]").addEventListener("click", () => close(null));
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(null); });

    box.querySelector("[data-submit]").addEventListener("click", () => {
      const name = box.querySelector("[data-name]").value.trim();
      if (name.length < 2) {
        box.querySelector("[data-error]").style.display = "block";
        return;
      }
      const startDate = box.querySelector("[data-start-date]").value || today;
      close({ name, startDate });
    });
  });
}

/**
 * @param {{name:string}} employee
 * @returns {Promise<{endDate:string, endReason:"resigned"|"transferred", transferredTo?:string} | null>}
 */
export function openEmployeeStatusDialog(employee) {
  return new Promise((resolve) => {
    const today = new Date().toISOString().slice(0, 10);

    const overlay = document.createElement("div");
    overlay.style.cssText =
      "position:fixed; inset:0; background:rgba(10,10,10,0.45); display:flex; align-items:center; justify-content:center; z-index:1000;";

    const box = document.createElement("div");
    box.style.cssText =
      "background:var(--white); border-radius:var(--radius-lg); padding:28px; max-width:360px; width:90%; box-shadow:var(--shadow-lg); font-family:inherit;";

    box.innerHTML = `
      <h3 style="font-size:16px; font-weight:700; margin-bottom:16px;">Mark ${employee.name} as left</h3>

      <label style="display:block; font-size:12.5px; font-weight:600; margin-bottom:6px;">Reason</label>
      <div style="display:flex; gap:8px; margin-bottom:14px;">
        <button type="button" data-reason="resigned" style="flex:1; padding:9px; border-radius:var(--radius-sm); border:1px solid var(--black); background:var(--black); color:var(--white); font-weight:600; font-size:13px; cursor:pointer;">Resigned</button>
        <button type="button" data-reason="transferred" style="flex:1; padding:9px; border-radius:var(--radius-sm); border:1px solid var(--gray-200); background:var(--white); color:var(--gray-800); font-weight:600; font-size:13px; cursor:pointer;">Transferred</button>
      </div>

      <div data-transfer-field style="display:none; margin-bottom:14px;">
        <label style="display:block; font-size:12.5px; font-weight:600; margin-bottom:6px;">Transferred to which store?</label>
        <input type="text" data-transferred-to placeholder="e.g. EG107 · Sheikh Zayed" style="width:100%; padding:10px 12px; border:1px solid var(--gray-200); border-radius:var(--radius-sm); font-size:14px; font-family:inherit;">
      </div>

      <label style="display:block; font-size:12.5px; font-weight:600; margin-bottom:6px;">Last active day at EG222</label>
      <input type="date" data-end-date value="${today}" style="width:100%; padding:10px 12px; border:1px solid var(--gray-200); border-radius:var(--radius-sm); font-size:14px; margin-bottom:6px; font-family:inherit;">
      <p data-error style="display:none; font-size:12px; color:var(--red); margin-bottom:10px;">Enter a valid date.</p>

      <div style="display:flex; gap:10px; margin-top:16px;">
        <button data-cancel style="flex:1; padding:10px; border-radius:var(--radius-sm); border:1px solid var(--gray-200); background:var(--white); font-weight:600; font-size:13.5px; cursor:pointer;">Cancel</button>
        <button data-submit style="flex:1; padding:10px; border-radius:var(--radius-sm); border:none; background:var(--black); color:var(--white); font-weight:600; font-size:13.5px; cursor:pointer;">Save</button>
      </div>
    `;

    overlay.appendChild(box);
    document.body.appendChild(overlay);

    let selectedReason = "resigned";
    const resignBtn = box.querySelector('[data-reason="resigned"]');
    const transferBtn = box.querySelector('[data-reason="transferred"]');
    const transferField = box.querySelector("[data-transfer-field]");

    function selectReason(reason) {
      selectedReason = reason;
      const isResigned = reason === "resigned";
      resignBtn.style.background = isResigned ? "var(--black)" : "var(--white)";
      resignBtn.style.color = isResigned ? "var(--white)" : "var(--gray-800)";
      resignBtn.style.borderColor = isResigned ? "var(--black)" : "var(--gray-200)";
      transferBtn.style.background = !isResigned ? "var(--black)" : "var(--white)";
      transferBtn.style.color = !isResigned ? "var(--white)" : "var(--gray-800)";
      transferBtn.style.borderColor = !isResigned ? "var(--black)" : "var(--gray-200)";
      transferField.style.display = isResigned ? "none" : "block";
    }
    resignBtn.addEventListener("click", () => selectReason("resigned"));
    transferBtn.addEventListener("click", () => selectReason("transferred"));

    function close(value) {
      document.body.removeChild(overlay);
      resolve(value);
    }

    box.querySelector("[data-cancel]").addEventListener("click", () => close(null));
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(null); });

    box.querySelector("[data-submit]").addEventListener("click", () => {
      const endDate = box.querySelector("[data-end-date]").value;
      if (!endDate) {
        box.querySelector("[data-error]").style.display = "block";
        return;
      }
      const transferredTo = box.querySelector("[data-transferred-to]").value.trim();
      close({ endDate, endReason: selectedReason, transferredTo: selectedReason === "transferred" ? transferredTo : "" });
    });
  });
}
