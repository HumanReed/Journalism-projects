
// --------------------------------------------------
// 1. SETTINGS
// --------------------------------------------------

const DATA_FOLDER = "./party_data/";
const RESULTS_PER_PAGE = 10;
const PREVIEW_WORDS = 50;

const THEMES = [
    "asuminen",
    "energia",
    "hallituksen toiminta",
    "kansainväliset suhteet",
    "kansalaisoikeudet",
    "kotimaan kauppa",
    "koulutus",
    "laki ja rikollisuus",
    "liikenne",
    "maahanmuutto",
    "maatalous",
    "makrotalous",
    "puolustus",
    "sosiaaliturva",
    "teknologia",
    "terveys",
    "työ",
    "ulkomaankauppa",
    "valtion maa-alueet",
    "ympäristö",
    "luokittelematon"
];

// --------------------------------------------------
// 2. HTML ELEMENTS
// --------------------------------------------------

const searchForm = document.getElementById("search-form");
const partySelect = document.getElementById("party-select");
const themeSelect = document.getElementById("theme-select");
const searchButton = document.getElementById("search-button");

const statusElement = document.getElementById("status");
const resultsSection = document.getElementById("results-section");
const resultsContainer = document.getElementById("results");

const searchDescription = document.getElementById(
    "search-description"
);

const resultCount = document.getElementById("result-count");
const resultRange = document.getElementById("result-range");

const pagination = document.getElementById("pagination");
const previousButton = document.getElementById("previous-page");
const nextButton = document.getElementById("next-page");
const pageInfo = document.getElementById("page-info");

// --------------------------------------------------
// 3. APPLICATION STATE
// --------------------------------------------------

let parties = [];
let filteredSpeeches = [];
let currentPage = 1;

// Previously downloaded party files
const partyCache = new Map();

// --------------------------------------------------
// 4. HELPER FUNCTIONS
// --------------------------------------------------

function formatTheme(theme) {

    if (theme === "luokittelematon") {
        return "Luokittelemattomat";
    }

    return theme.charAt(0).toUpperCase() + theme.slice(1);
}

function formatDate(date) {

    if (!date) {
        return "Päivämäärä ei tiedossa";
    }

    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);

    if (!match) {
        return date;
    }

    const [, year, month, day] = match;

    return `${day}.${month}.${year}`;
}

function formatNumber(number) {
    return number.toLocaleString("fi-FI");
}

function createElement(tag, className, text) {

    const element = document.createElement(tag);

    if (className) {
        element.className = className;
    }

    if (text !== undefined) {
        element.textContent = text;
    }

    return element;
}

function setStatus(message, isError = false) {

    statusElement.textContent = message;
    statusElement.classList.toggle("error", isError);
}

// --------------------------------------------------
// 5. POPULATE DROPDOWN MENUS
// --------------------------------------------------

async function initializeSearch() {

    setStatus("Ladataan hakukonetta...");

    try {

        const response = await fetch(
            DATA_FOLDER + "parties.json"
        );

        if (!response.ok) {
            throw new Error("Party index could not be loaded.");
        }

        parties = await response.json();

        parties.sort((a, b) =>
            a.name.localeCompare(b.name, "fi")
        );

        // Parliamentary group options

        parties.forEach(party => {

            const option = document.createElement("option");

            option.value = party.code;
            option.textContent = party.name;

            partySelect.appendChild(option);
        });

        // Theme options

        THEMES.forEach(theme => {

            const option = document.createElement("option");

            option.value = theme;
            option.textContent = formatTheme(theme);

            themeSelect.appendChild(option);
        });

        searchButton.disabled = false;

        setStatus("");

    } catch (error) {

        console.error(error);

        setStatus(
            "Hakukoneen aineistoa ei voitu ladata.",
            true
        );
    }
}

// --------------------------------------------------
// 6. LOAD SELECTED PARTY DATA
// --------------------------------------------------

async function loadPartyData(partyCode) {

    // Use previously downloaded data if available

    if (partyCache.has(partyCode)) {
        return partyCache.get(partyCode);
    }

    const party = parties.find(
        item => item.code === partyCode
    );

    if (!party) {
        throw new Error("Unknown parliamentary group.");
    }

    setStatus(`Ladataan aineistoa: ${party.name}...`);

    const response = await fetch(
        DATA_FOLDER + party.file
    );

    if (!response.ok) {
        throw new Error("Speech file could not be loaded.");
    }

    const speeches = await response.json();

    // Sort newest first

    speeches.sort((a, b) =>
        (b.date || "").localeCompare(a.date || "")
    );

    // Store data in memory for subsequent searches

    partyCache.set(partyCode, speeches);

    return speeches;
}

// --------------------------------------------------
// 7. PERFORM SEARCH
// --------------------------------------------------

async function performSearch(event) {

    event.preventDefault();

    const partyCode = partySelect.value;
    const theme = themeSelect.value;

    if (!partyCode || !theme) {
        return;
    }

    searchButton.disabled = true;
    partySelect.disabled = true;
    themeSelect.disabled = true;

    resultsSection.hidden = true;

    setStatus("Haetaan puheenvuoroja...");

    try {

        const speeches = await loadPartyData(partyCode);

        // Match the theme anywhere in the themes array

        filteredSpeeches = speeches.filter(speech =>

            Array.isArray(speech.themes) &&
            speech.themes.some(value =>
                String(value).trim().toLowerCase() === theme
            )

        );

        currentPage = 1;

        const selectedParty = parties.find(
            party => party.code === partyCode
        );

        searchDescription.textContent =
            `${selectedParty.name} · ${formatTheme(theme)}`;

        setStatus("");

        resultsSection.hidden = false;

        renderResults();

    } catch (error) {

        console.error(error);

        setStatus(
            "Puheenvuorojen lataaminen epäonnistui. " +
            "Yritä uudelleen.",
            true
        );

    } finally {

        searchButton.disabled = false;
        partySelect.disabled = false;
        themeSelect.disabled = false;
    }
}

// --------------------------------------------------
// 8. CREATE SPEECH PREVIEW
// --------------------------------------------------

function getPreview(text) {

    const fullText = String(text || "").trim();

    if (!fullText) {

        return {
            preview: "Puheenvuoron teksti ei ole saatavilla.",
            remaining: ""
        };
    }

    // Find the words while preserving original formatting

    const words = [...fullText.matchAll(/\S+/g)];

    if (words.length <= PREVIEW_WORDS) {

        return {
            preview: fullText,
            remaining: ""
        };
    }

    const lastWord = words[PREVIEW_WORDS - 1];

    const splitPosition =
        lastWord.index + lastWord[0].length;

    return {
        preview: fullText.slice(0, splitPosition),
        remaining: fullText.slice(splitPosition).trim()
    };
}

// --------------------------------------------------
// 9. CREATE INDIVIDUAL SPEECH RESULT
// --------------------------------------------------

function createSpeechResult(speech) {

    const article = createElement(
        "article",
        "speech-result"
    );

    // Speaker and date

    const header = createElement("div", "speech-header");

    header.appendChild(
        createElement(
            "h3",
            "speaker",
            speech.speaker || "Tuntematon puhuja"
        )
    );

    header.appendChild(
        createElement(
            "span",
            "speech-date",
            formatDate(speech.date)
        )
    );

    article.appendChild(header);

    // Parliamentary group

    article.appendChild(
        createElement(
            "p",
            "party-name",
            speech.party || ""
        )
    );

    // Discussion title

    article.appendChild(
        createElement(
            "p",
            "discussion-title",
            speech.discussion_title ||
            "Käsiteltävän asian otsikko ei tiedossa"
        )
    );

    // Theme tags

    const themeContainer = createElement(
        "div",
        "speech-themes"
    );

    (speech.themes || []).forEach(theme => {

        themeContainer.appendChild(
            createElement(
                "span",
                "theme-tag",
                formatTheme(theme)
            )
        );
    });

    article.appendChild(themeContainer);

    // Speech preview

    const { preview, remaining } = getPreview(speech.speech);

    const previewElement = createElement(
        "div",
        "speech-preview",
        preview + (remaining ? "..." : "")
    );

    article.appendChild(previewElement);

    // Expandable full speech

    if (remaining) {

        const details = createElement(
            "details",
            "speech-details"
        );

        const summary = document.createElement("summary");

        summary.appendChild(
            createElement(
                "span",
                "open-label",
                "Lue koko puheenvuoro"
            )
        );

        summary.appendChild(
            createElement(
                "span",
                "close-label",
                "Sulje puheenvuoro"
            )
        );

        details.appendChild(summary);

        const fullSpeechElement = createElement(
            "div",
            "full-speech",
            remaining
        );

        details.appendChild(fullSpeechElement);

        // Remove preview ellipsis when expanded.
        // Restore it when collapsed.

        details.addEventListener("toggle", () => {

            previewElement.textContent = details.open
                ? preview
                : preview + "...";
        });

        article.appendChild(details);
    }

    // Original speech ID

    article.appendChild(
        createElement(
            "p",
            "speech-id",
            speech.id
        )
    );

    return article;
}

// --------------------------------------------------
// 10. DISPLAY RESULTS
// --------------------------------------------------

function renderResults() {

    resultsContainer.replaceChildren();

    const totalResults = filteredSpeeches.length;

    resultCount.textContent =
        `${formatNumber(totalResults)} puheenvuoroa`;

    if (totalResults === 0) {

        resultRange.textContent = "";

        resultsContainer.appendChild(
            createElement(
                "p",
                "",
                "Hakuehdoilla ei löytynyt puheenvuoroja."
            )
        );

        pagination.hidden = true;

        return;
    }

    const totalPages = Math.ceil(
        totalResults / RESULTS_PER_PAGE
    );

    const startIndex =
        (currentPage - 1) * RESULTS_PER_PAGE;

    const endIndex = Math.min(
        startIndex + RESULTS_PER_PAGE,
        totalResults
    );

    resultRange.textContent =
        `Näytetään ${formatNumber(startIndex + 1)}` +
        `–${formatNumber(endIndex)} / ` +
        `${formatNumber(totalResults)}`;

    // Get only the ten speeches on the current page

    const pageSpeeches = filteredSpeeches.slice(
        startIndex,
        endIndex
    );

    pageSpeeches.forEach(speech => {

        resultsContainer.appendChild(
            createSpeechResult(speech)
        );
    });

    // Update pagination

    pagination.hidden = totalPages <= 1;

    pageInfo.textContent =
        `${currentPage} / ${totalPages}`;

    previousButton.disabled = currentPage === 1;
    nextButton.disabled = currentPage === totalPages;
}

// --------------------------------------------------
// 11. PAGINATION EVENTS
// --------------------------------------------------

previousButton.addEventListener("click", () => {

    if (currentPage > 1) {

        currentPage--;

        renderResults();

        resultsSection.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }
});

nextButton.addEventListener("click", () => {

    const totalPages = Math.ceil(
        filteredSpeeches.length / RESULTS_PER_PAGE
    );

    if (currentPage < totalPages) {

        currentPage++;

        renderResults();

        resultsSection.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }
});

// --------------------------------------------------
// 12. START APPLICATION
// --------------------------------------------------

searchForm.addEventListener("submit", performSearch);

initializeSearch();
