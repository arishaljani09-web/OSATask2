document.addEventListener("DOMContentLoaded", () => {
    // 1. Text Size Scaling Logic (Adjusts the root CSS variable)
    let currentFontSize = 16;
    const minSize = 12;
    const maxSize = 24;

    const updateFontSize = (newSize) => {
        currentFontSize = Math.min(Math.max(newSize, minSize), maxSize);
        document.documentElement.style.setProperty("--base-font-size", `${currentFontSize}px`);
    };

    document.getElementById("btn-text-decrease").addEventListener("click", () => updateFontSize(currentFontSize - 2));
    document.getElementById("btn-text-reset").addEventListener("click", () => updateFontSize(16));
    document.getElementById("btn-text-increase").addEventListener("click", () => updateFontSize(currentFontSize + 2));

    // 2. High Contrast Toggle Logic
    const contrastBtn = document.getElementById("btn-contrast");
    contrastBtn.addEventListener("click", () => {
        const isHighContrast = document.body.classList.toggle("high-contrast");
        contrastBtn.textContent = isHighContrast ? "Contrast: High" : "Contrast: Standard";
        contrastBtn.setAttribute("aria-pressed", isHighContrast);
    });

    // 3. Fetch Logged-In User's Stats & Plans from Python API
    fetch("/api/dashboard-data")
        .then((response) => {
            if (!response.ok) return null;
            return response.json();
        })
        .then((data) => {
            if (!data) return;

            // Update welcome banner with user's full name
            const usernameEl = document.getElementById("display-username");
            if (data.user_name && usernameEl) {
                usernameEl.textContent = data.user_name;
            }

            // Update stat values
            document.getElementById("steps-val").textContent = data.daily_steps.toLocaleString();
            document.getElementById("steps-goal").textContent = `Goal: ${data.step_goal.toLocaleString()} steps`;
            document.getElementById("calories-val").textContent = `${data.calories_burned} kcal`;
            document.getElementById("minutes-val").textContent = `${data.active_minutes} mins`;
            document.getElementById("hr-val").textContent = `${data.heart_rate_avg} bpm`;

            // Update step progress bar width
            const stepPercent = Math.min((data.daily_steps / data.step_goal) * 100, 100);
            document.getElementById("steps-bar").style.width = `${stepPercent}%`;

            // Build and display the user's fitness plan cards
            if (data.plans && data.plans.length > 0) {
                const plansContainer = document.getElementById("workout-list");
                plansContainer.innerHTML = "";

                data.plans.forEach((plan) => {
                    const badgeClass = plan.plan_type.toLowerCase() === "nutrition" ? "plan-badge nutrition" : "plan-badge";
                    const card = document.createElement("div");
                    card.className = "plan-item";
                    card.innerHTML = `
                        <span class="${badgeClass}">${plan.plan_type}</span>
                        <h3>${plan.title}</h3>
                        <p>${plan.details}</p>
                    `;
                    plansContainer.appendChild(card);
                });
            }
        });
});