(() => {
  const app = document.querySelector("[data-booking-app]");
  if (!app) return;

  const endpoint = app.dataset.bookingEndpoint?.trim() || "";
  const calendar = app.querySelector("[data-booking-calendar]");
  const status = app.querySelector("[data-booking-status]");
  const days = app.querySelector("[data-booking-days]");
  const weekLabel = app.querySelector("[data-week-label]");
  const previousWeek = app.querySelector("[data-week-previous]");
  const nextWeek = app.querySelector("[data-week-next]");
  const cardTitle = app.querySelector("[data-booking-card-title]");
  const details = app.querySelector("[data-booking-details]");
  const selectionTime = app.querySelector("[data-selection-time]");
  const selectionMeta = app.querySelector("[data-selection-meta]");
  const form = app.querySelector("[data-booking-form]");
  let responseFrame = app.querySelector("[data-booking-response]");
  const submit = app.querySelector("[data-booking-submit]");
  const formError = app.querySelector("[data-booking-form-error]");
  const success = app.querySelector("[data-booking-success]");
  const successCopy = app.querySelector("[data-booking-success-copy]");
  const bookAnother = app.querySelector("[data-book-another]");
  const durationInputs = [...app.querySelectorAll('input[name="duration-choice"]')];
  const formatInputs = [...app.querySelectorAll('input[name="format-choice"]')];
  const visitorTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Australia/Sydney";
  const sydneyTimeZone = "Australia/Sydney";
  const minWeekOffset = 0;
  const maxWeekOffset = 8;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const state = {
    duration: 15,
    format: "online",
    weekOffset: 0,
    token: "",
    selectedSlot: null,
    requestNumber: 0,
    submitTimer: 0,
    submissionId: 0,
    pending: null,
  };

  const visitorZoneLabel = document.querySelector("[data-visitor-time-zone]");
  if (visitorZoneLabel) {
    const readableZone = visitorTimeZone.replaceAll("_", " ").replace("/", " / ");
    visitorZoneLabel.textContent = visitorTimeZone === sydneyTimeZone
      ? "Times below are in Sydney time"
      : `Times below use ${readableZone}`;
  }

  const datePartsInZone = (date, timeZone) => {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return {
      year: Number(values.year),
      month: Number(values.month),
      day: Number(values.day),
    };
  };

  const dateKeyInZone = (date, timeZone) => {
    const value = datePartsInZone(date, timeZone);
    return `${value.year}-${String(value.month).padStart(2, "0")}-${String(value.day).padStart(2, "0")}`;
  };

  const isoDate = (date) => [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
  ].join("-");

  const currentSydneyParts = datePartsInZone(new Date(), sydneyTimeZone);
  const currentSydneyDate = new Date(Date.UTC(
    currentSydneyParts.year,
    currentSydneyParts.month - 1,
    currentSydneyParts.day,
  ));
  const weekdayIndex = (currentSydneyDate.getUTCDay() + 6) % 7;
  const currentWeekMonday = new Date(currentSydneyDate);
  currentWeekMonday.setUTCDate(currentWeekMonday.getUTCDate() - weekdayIndex);

  const selectedWeekStart = () => {
    const next = new Date(currentWeekMonday);
    next.setUTCDate(next.getUTCDate() + state.weekOffset * 7);
    return next;
  };

  const weekRangeText = () => {
    const start = selectedWeekStart();
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 4);
    const shortDate = new Intl.DateTimeFormat("en-AU", {
      timeZone: "UTC",
      day: "numeric",
      month: "short",
    });
    return `${shortDate.format(start)} – ${shortDate.format(end)}`;
  };

  const setStatus = (message, options = {}) => {
    status.hidden = false;
    days.hidden = true;
    status.replaceChildren();
    if (options.loading) {
      const loader = document.createElement("span");
      loader.className = "booking-loader";
      loader.setAttribute("aria-hidden", "true");
      status.append(loader);
    }
    const copy = document.createElement("p");
    if (options.heading) {
      const heading = document.createElement("strong");
      heading.textContent = options.heading;
      copy.append(heading);
    }
    copy.append(document.createTextNode(message));
    status.append(copy);
  };

  const cleanupJsonp = (callbackName, script) => {
    delete window[callbackName];
    script.onload = null;
    script.onerror = null;
    script.remove();
  };

  const requestAvailability = (startDate, duration) => new Promise((resolve, reject) => {
    const callbackName = `andrewBookingAvailability${Date.now()}${Math.floor(Math.random() * 10000)}`;
    const script = document.createElement("script");
    const url = new URL(endpoint);
    url.searchParams.set("action", "availability");
    url.searchParams.set("start", startDate);
    url.searchParams.set("duration", String(duration));
    url.searchParams.set("callback", callbackName);
    let settled = false;
    const settle = (error, payload) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      // A removed JSONP script can still execute. Keep its callback callable
      // until load/error confirms the request has finished, even after timeout.
      window[callbackName] = () => {};
      if (error) reject(error);
      else resolve(payload);
    };
    const timer = window.setTimeout(() => {
      settle(new Error("The calendar took too long to respond."));
    }, 12_000);

    window[callbackName] = (payload) => settle(null, payload);
    script.onload = () => {
      settle(new Error("The calendar returned an incomplete response."));
      cleanupJsonp(callbackName, script);
    };
    script.onerror = () => {
      settle(new Error("The calendar could not be reached."));
      cleanupJsonp(callbackName, script);
    };
    script.src = url.toString();
    document.head.append(script);
  });

  const dayHeading = new Intl.DateTimeFormat("en-AU", {
    timeZone: visitorTimeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  const weekdayName = new Intl.DateTimeFormat("en-AU", {
    timeZone: visitorTimeZone,
    weekday: "long",
  });
  const slotTime = new Intl.DateTimeFormat("en-AU", {
    timeZone: visitorTimeZone,
    hour: "numeric",
    minute: "2-digit",
  });
  const fullSelectionTime = new Intl.DateTimeFormat("en-AU", {
    timeZone: visitorTimeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "numeric",
    minute: "2-digit",
  });

  const chooseSlot = (button, slot) => {
    days.querySelectorAll("[data-slot]").forEach((item) => {
      item.setAttribute("aria-pressed", String(item === button));
    });
    state.selectedSlot = slot;
    selectionTime.textContent = fullSelectionTime.format(new Date(slot.start));
    selectionMeta.textContent = `${state.duration} minutes · ${state.format === "online" ? "Online via Google Meet" : "In person"}`;
    details.hidden = false;
    formError.hidden = true;
    form.querySelector("[data-form-start]").value = slot.start;
    form.querySelector("[data-form-duration]").value = String(state.duration);
    form.querySelector("[data-form-format]").value = state.format;
    form.querySelector("[data-form-time-zone]").value = visitorTimeZone;
    form.querySelector("[data-form-token]").value = state.token;
    form.querySelector("[data-form-origin]").value = window.location.origin;
    details.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "nearest" });
  };

  const renderDays = (payload) => {
    const groups = new Map();
    payload.days.forEach((day) => {
      if (!day.slots.length) {
        const anchor = new Date(day.anchor);
        const key = dateKeyInZone(anchor, visitorTimeZone);
        if (!groups.has(key)) groups.set(key, { key, anchor, slots: [] });
        return;
      }

      day.slots.forEach((slot) => {
        const start = new Date(slot.start);
        const key = dateKeyInZone(start, visitorTimeZone);
        if (!groups.has(key)) groups.set(key, { key, anchor: start, slots: [] });
        groups.get(key).slots.push(slot);
      });
    });

    const orderedGroups = [...groups.values()].sort((a, b) => a.key.localeCompare(b.key));
    days.innerHTML = "";
    days.style.setProperty("--booking-day-count", String(Math.max(orderedGroups.length, 1)));

    orderedGroups.forEach((group) => {
      const article = document.createElement("article");
      article.className = "booking-day";
      const heading = document.createElement("div");
      heading.className = "booking-day-head";
      const weekday = document.createElement("span");
      weekday.textContent = weekdayName.format(group.anchor);
      const date = document.createElement("strong");
      date.textContent = dayHeading.format(group.anchor);
      heading.append(weekday, date);
      article.append(heading);

      if (!group.slots.length) {
        const empty = document.createElement("p");
        empty.className = "booking-day-empty";
        empty.textContent = "No openings";
        article.append(empty);
      } else {
        const slotList = document.createElement("div");
        slotList.className = "booking-slots";
        group.slots.forEach((slot) => {
          const button = document.createElement("button");
          button.className = "booking-slot";
          button.type = "button";
          button.dataset.slot = slot.start;
          button.setAttribute("aria-pressed", "false");
          button.textContent = slotTime.format(new Date(slot.start));
          button.setAttribute(
            "aria-label",
            `${fullSelectionTime.format(new Date(slot.start))}, ${state.duration} minutes`,
          );
          button.addEventListener("click", () => chooseSlot(button, slot));
          slotList.append(button);
        });
        article.append(slotList);
      }
      days.append(article);
    });

    status.hidden = true;
    days.hidden = false;
  };

  const loadAvailability = async () => {
    state.requestNumber += 1;
    const requestNumber = state.requestNumber;
    state.selectedSlot = null;
    state.token = "";
    details.hidden = true;
    success.hidden = true;
    cardTitle.textContent = `Choose a ${state.duration}-minute time`;
    weekLabel.textContent = weekRangeText();
    previousWeek.disabled = state.weekOffset <= minWeekOffset;
    nextWeek.disabled = state.weekOffset >= maxWeekOffset;
    setStatus("Checking the calendar…", { loading: true });

    if (!endpoint) {
      setStatus("Please email me while the booking calendar is being updated.", {
        heading: "Online booking is temporarily unavailable.",
      });
      return;
    }

    try {
      const payload = await requestAvailability(isoDate(selectedWeekStart()), state.duration);
      if (requestNumber !== state.requestNumber) return;
      if (!payload?.ok) throw new Error(payload?.message || "Availability could not be loaded.");
      const hasOpenings = payload.days.some((day) => day.slots.length > 0);
      if (!hasOpenings && state.weekOffset === 0 && maxWeekOffset > 0) {
        state.weekOffset = 1;
        loadAvailability();
        return;
      }
      state.token = payload.token;
      renderDays(payload);
    } catch (error) {
      if (requestNumber !== state.requestNumber) return;
      setStatus("Try the next week, refresh the page, or email me instead.", {
        heading: error.message || "Availability could not be loaded.",
      });
    }
  };

  const updateFormat = () => {
    state.format = formatInputs.find((input) => input.checked)?.value || "online";
    if (!state.selectedSlot) return;
    selectionMeta.textContent = `${state.duration} minutes · ${state.format === "online" ? "Online via Google Meet" : "In person"}`;
    form.querySelector("[data-form-format]").value = state.format;
  };

  durationInputs.forEach((input) => {
    input.addEventListener("change", () => {
      state.duration = Number(input.value);
      loadAvailability();
    });
  });

  formatInputs.forEach((input) => input.addEventListener("change", updateFormat));

  previousWeek.addEventListener("click", () => {
    if (state.weekOffset <= minWeekOffset) return;
    state.weekOffset -= 1;
    loadAvailability();
  });

  nextWeek.addEventListener("click", () => {
    if (state.weekOffset >= maxWeekOffset) return;
    state.weekOffset += 1;
    loadAvailability();
  });

  // HtmlService may run its reply script below a Google wrapper frame. Only
  // accept the new browsing context created for THIS submit or its descendants.
  const isResponseWindow = (source, expected) => {
    try {
      for (let frame = source, depth = 0; frame && depth < 8; depth += 1) {
        if (frame === expected) return true;
        const parent = frame.parent;
        if (!parent || parent === frame) return false;
        frame = parent;
      }
    } catch {
      // A closed or inaccessible browsing context is not a confirmation.
    }
    return false;
  };
  const isReplyOrigin = (origin) => (
    origin === "https://script.google.com" ||
    origin === "https://script.googleusercontent.com" ||
    /^https:\/\/[a-z0-9-]+(?:-script|\.script)\.googleusercontent\.com$/.test(origin)
  );

  form.addEventListener("submit", (event) => {
    if (state.pending) {
      event.preventDefault();
      return;
    }
    if (!state.selectedSlot || !endpoint || !responseFrame) {
      event.preventDefault();
      formError.textContent = "Choose an available time before confirming the booking.";
      formError.hidden = false;
      return;
    }

    const freshFrame = responseFrame.cloneNode(false);
    freshFrame.name = `booking-response-${++state.submissionId}`;
    responseFrame.replaceWith(freshFrame);
    responseFrame = freshFrame;
    if (!freshFrame.contentWindow) {
      event.preventDefault();
      formError.textContent = "The booking form could not open. Please email me instead.";
      formError.hidden = false;
      return;
    }
    const attempt = { frame: freshFrame.contentWindow, email: form.elements.email.value };
    state.pending = attempt;
    form.target = freshFrame.name;
    form.action = endpoint;
    formError.hidden = true;
    submit.disabled = true;
    submit.textContent = "Confirming…";
    window.clearTimeout(state.submitTimer);
    state.submitTimer = window.setTimeout(() => {
      if (state.pending !== attempt) return;
      state.pending = null;
      state.submitTimer = 0;
      submit.disabled = false;
      submit.textContent = "Confirm booking";
      formError.textContent = "I couldn’t confirm whether this time was booked. Check your email for an invitation before trying again.";
      formError.hidden = false;
    }, 20_000);
  });

  window.addEventListener("message", (event) => {
    const attempt = state.pending;
    if (!attempt || !isReplyOrigin(event.origin) || !isResponseWindow(event.source, attempt.frame)) return;
    const reply = event.data;
    if (!reply || reply.source !== "andrew-booking" || typeof reply.ok !== "boolean") return;

    state.pending = null;
    window.clearTimeout(state.submitTimer);
    state.submitTimer = 0;
    submit.disabled = false;
    submit.textContent = "Confirm booking";

    if (!reply.ok) {
      formError.textContent = typeof reply.message === "string" && reply.message
        ? reply.message : "That time could not be booked. Refresh the calendar and try again.";
      formError.hidden = false;
      if (reply.refresh === true) loadAvailability();
      return;
    }

    app.querySelector(".booking-week-nav").hidden = true;
    status.hidden = true;
    days.hidden = true;
    details.hidden = true;
    successCopy.textContent = `A calendar invitation has been sent to ${attempt.email}.`;
    success.hidden = false;
  });

  bookAnother.addEventListener("click", () => {
    form.reset();
    durationInputs[0].checked = true;
    formatInputs[0].checked = true;
    state.duration = 15;
    state.format = "online";
    app.querySelector(".booking-week-nav").hidden = false;
    loadAvailability();
  });

  loadAvailability();
})();
