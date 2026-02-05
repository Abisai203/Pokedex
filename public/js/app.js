// ========================================
// ESTADO GLOBAL DE LA APLICACIÓN
// ========================================
const AppState = {
    allPokemon: [],
    filteredPokemon: [],
    types: [],
    selectedTypes: new Set(),
    filters: {
        searchText: '',
        notOperator: false
    },
    isLoading: false,
    hasError: false
};

// ========================================
// ELEMENTOS DEL DOM
// ========================================
const DOM = {
    loadingScreen: null,
    loadingText: null,
    loadingProgress: null,
    errorModal: null,
    errorMessage: null,
    errorDetails: null,
    mainContainer: null,
    searchInput: null,
    typeFilter: null,
    selectedTypesContainer: null,
    notOperator: null,
    clearFilters: null,
    pokemonGrid: null,
    noResults: null,
    totalPokemon: null,
    filteredCount: null,
    typesCount: null
};

// ========================================
// INICIALIZACIÓN
// ========================================
document.addEventListener('DOMContentLoaded', () => {
    initializeDOMElements();
    initializeEventListeners();
    loadApplication();
});

function initializeDOMElements() {
    DOM.loadingScreen = document.getElementById('loadingScreen');
    DOM.loadingText = document.getElementById('loadingText');
    DOM.loadingProgress = document.getElementById('loadingProgress');
    DOM.errorModal = document.getElementById('errorModal');
    DOM.errorMessage = document.getElementById('errorMessage');
    DOM.errorDetails = document.getElementById('errorDetails');
    DOM.mainContainer = document.getElementById('mainContainer');
    DOM.searchInput = document.getElementById('searchInput');
    DOM.typeFilter = document.getElementById('typeFilter');
    DOM.selectedTypesContainer = document.getElementById('selectedTypes');
    DOM.notOperator = document.getElementById('notOperator');
    DOM.clearFilters = document.getElementById('clearFilters');
    DOM.pokemonGrid = document.getElementById('pokemonGrid');
    DOM.noResults = document.getElementById('noResults');
    DOM.totalPokemon = document.getElementById('totalPokemon');
    DOM.filteredCount = document.getElementById('filteredCount');
    DOM.typesCount = document.getElementById('typesCount');
}

function initializeEventListeners() {
    // Búsqueda por texto
    DOM.searchInput.addEventListener('input', debounce(handleSearchInput, 300));
    
    // Selector de tipos (múltiple)
    DOM.typeFilter.addEventListener('change', handleTypeFilterChange);
    
    // Operador NOT
    DOM.notOperator.addEventListener('change', handleNotOperatorChange);
    
    // Limpiar filtros
    DOM.clearFilters.addEventListener('click', clearAllFilters);
}

// ========================================
// CARGA DE DATOS
// ========================================
async function loadApplication() {
    try {
        AppState.isLoading = true;
        updateLoadingStatus('Conectando con la PokéAPI...', 10);

        // Cargar tipos primero
        await loadPokemonTypes();
        updateLoadingStatus('Tipos de Pokémon cargados...', 30);

        // Cargar lista de Pokémon
        await loadPokemonList();
        updateLoadingStatus('Lista de Pokémon obtenida...', 50);

        // Cargar detalles de todos los Pokémon
        await loadAllPokemonDetails();
        updateLoadingStatus('Completado!', 100);

        // Inicializar vista
        await new Promise(resolve => setTimeout(resolve, 500));
        showMainApplication();
        
    } catch (error) {
        console.error('Error al cargar la aplicación:', error);
        showError(
            'No se pudo inicializar la aplicación',
            `Error: ${error.message}`,
            'Por favor, verifica tu conexión a internet y vuelve a intentarlo.'
        );
    } finally {
        AppState.isLoading = false;
    }
}

async function loadPokemonTypes() {
    try {
        const response = await fetchWithTimeout('/api/types', 10000);
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        const data = await response.json();
        AppState.types = data.types;
        
        // Poblar el selector de tipos
        populateTypeSelector();
        
    } catch (error) {
        console.error('Error al cargar tipos:', error);
        throw new Error('No se pudieron cargar los tipos de Pokémon');
    }
}

async function loadPokemonList() {
    try {
        const response = await fetchWithTimeout('/api/pokemon?limit=999', 15000);
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        const data = await response.json();
        
        if (!data.results || data.results.length === 0) {
            throw new Error('La API no devolvió resultados');
        }

        console.log(`Se obtuvieron ${data.results.length} Pokémon`);
        
        // Guardar la lista inicial
        AppState.allPokemon = data.results.map((pokemon, index) => ({
            id: index + 1,
            name: pokemon.name,
            url: pokemon.url
        }));
        
    } catch (error) {
        console.error('Error al cargar lista de Pokémon:', error);
        throw new Error('No se pudo obtener la lista de Pokémon');
    }
}

async function loadAllPokemonDetails() {
    try {
        const batchSize = 50;
        const totalBatches = Math.ceil(AppState.allPokemon.length / batchSize);
        let loadedCount = 0;

        for (let i = 0; i < totalBatches; i++) {
            const start = i * batchSize;
            const end = Math.min(start + batchSize, AppState.allPokemon.length);
            const batch = AppState.allPokemon.slice(start, end);
            
            const ids = batch.map(p => p.id);
            
            try {
                const response = await fetchWithTimeout('/api/pokemon/batch', 30000, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ ids })
                });

                if (!response.ok) {
                    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
                }

                const data = await response.json();
                
                // Combinar datos
                data.pokemon.forEach(details => {
                    const index = AppState.allPokemon.findIndex(p => p.id === details.id);
                    if (index !== -1) {
                        AppState.allPokemon[index] = {
                            ...AppState.allPokemon[index],
                            ...details
                        };
                    }
                });

                loadedCount += data.pokemon.length;
                const progress = 50 + (loadedCount / AppState.allPokemon.length) * 50;
                updateLoadingStatus(
                    `Cargando detalles: ${loadedCount}/${AppState.allPokemon.length} Pokémon...`,
                    progress
                );

            } catch (error) {
                console.error(`Error en lote ${i + 1}:`, error);
                // Continuar con el siguiente lote
            }
        }

        // Filtrar Pokémon que no se cargaron correctamente
        AppState.allPokemon = AppState.allPokemon.filter(p => p.types && p.sprite);
        
        if (AppState.allPokemon.length === 0) {
            throw new Error('No se pudieron cargar los detalles de ningún Pokémon');
        }

        console.log(`Detalles cargados para ${AppState.allPokemon.length} Pokémon`);
        
        // Inicializar lista filtrada
        AppState.filteredPokemon = [...AppState.allPokemon];
        
    } catch (error) {
        console.error('Error al cargar detalles:', error);
        throw new Error('Error al obtener detalles de los Pokémon');
    }
}

// ========================================
// UTILIDADES DE RED
// ========================================
async function fetchWithTimeout(url, timeout = 8000, options = {}) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    try {
        const response = await fetch(url, {
            ...options,
            signal: controller.signal
        });
        clearTimeout(timeoutId);
        return response;
    } catch (error) {
        clearTimeout(timeoutId);
        if (error.name === 'AbortError') {
            throw new Error('La solicitud tardó demasiado tiempo (timeout)');
        }
        throw error;
    }
}

function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// ========================================
// MANEJO DE ERRORES
// ========================================
function showError(title, message, details = '') {
    DOM.errorMessage.textContent = message;
    DOM.errorDetails.textContent = details;
    DOM.errorModal.classList.add('active');
    
    // Ocultar loading screen si está visible
    if (DOM.loadingScreen) {
        DOM.loadingScreen.style.display = 'none';
    }
}

function closeErrorModal() {
    DOM.errorModal.classList.remove('active');
}

function retryConnection() {
    closeErrorModal();
    DOM.loadingScreen.style.display = 'flex';
    DOM.mainContainer.style.display = 'none';
    
    // Resetear estado
    AppState.allPokemon = [];
    AppState.filteredPokemon = [];
    AppState.selectedTypes.clear();
    
    // Reintentar carga
    loadApplication();
}

// Hacer funciones globales para los botones del modal
window.closeErrorModal = closeErrorModal;
window.retryConnection = retryConnection;

// ========================================
// UI - LOADING Y TRANSICIONES
// ========================================
function updateLoadingStatus(text, progress) {
    if (DOM.loadingText) {
        DOM.loadingText.textContent = text;
    }
    if (DOM.loadingProgress) {
        DOM.loadingProgress.style.width = `${progress}%`;
    }
}

function showMainApplication() {
    DOM.loadingScreen.classList.add('fade-out');
    
    setTimeout(() => {
        DOM.loadingScreen.style.display = 'none';
        DOM.mainContainer.style.display = 'block';
        updateStats();
        renderPokemonGrid();
    }, 300);
}

// ========================================
// UI - SELECTORES Y FILTROS
// ========================================
function populateTypeSelector() {
    // Limpiar opciones existentes excepto la primera
    DOM.typeFilter.innerHTML = '<option value="">Seleccionar tipos...</option>';
    
    // Agregar opciones de tipos
    AppState.types.forEach(type => {
        const option = document.createElement('option');
        option.value = type;
        option.textContent = capitalizeFirst(type);
        DOM.typeFilter.appendChild(option);
    });
}

function handleTypeFilterChange(e) {
    const selectedOptions = Array.from(e.target.selectedOptions);
    
    selectedOptions.forEach(option => {
        if (option.value && !AppState.selectedTypes.has(option.value)) {
            AppState.selectedTypes.add(option.value);
        }
    });
    
    // Resetear el selector
    e.target.value = '';
    
    updateSelectedTypesDisplay();
    applyFilters();
}

function updateSelectedTypesDisplay() {
    DOM.selectedTypesContainer.innerHTML = '';
    
    AppState.selectedTypes.forEach(type => {
        const tag = document.createElement('div');
        tag.className = `selected-type-tag type-${type}`;
        tag.innerHTML = `
            ${capitalizeFirst(type)}
            <span class="remove-type">×</span>
        `;
        
        tag.addEventListener('click', () => {
            AppState.selectedTypes.delete(type);
            updateSelectedTypesDisplay();
            applyFilters();
        });
        
        DOM.selectedTypesContainer.appendChild(tag);
    });
}

function handleSearchInput(e) {
    AppState.filters.searchText = e.target.value.trim().toLowerCase();
    applyFilters();
}

function handleNotOperatorChange(e) {
    AppState.filters.notOperator = e.target.checked;
    applyFilters();
}

function clearAllFilters() {
    // Resetear valores
    DOM.searchInput.value = '';
    DOM.typeFilter.value = '';
    DOM.notOperator.checked = false;
    
    // Resetear estado
    AppState.filters.searchText = '';
    AppState.filters.notOperator = false;
    AppState.selectedTypes.clear();
    
    updateSelectedTypesDisplay();
    applyFilters();
}

// ========================================
// LÓGICA DE FILTRADO
// ========================================
function applyFilters() {
    const { searchText, notOperator } = AppState.filters;
    const hasTextFilter = searchText.length > 0;
    const hasTypeFilter = AppState.selectedTypes.size > 0;
    
    // Si no hay filtros, mostrar todo
    if (!hasTextFilter && !hasTypeFilter) {
        AppState.filteredPokemon = [...AppState.allPokemon];
        renderPokemonGrid();
        return;
    }
    
    AppState.filteredPokemon = AppState.allPokemon.filter(pokemon => {
        let matchesTextFilter = true;
        let matchesTypeFilter = true;
        
        // FILTRO DE TEXTO (nombre o número)
        if (hasTextFilter) {
            const matchesName = pokemon.name.toLowerCase().includes(searchText);
            const matchesId = pokemon.id.toString().includes(searchText.replace('#', ''));
            
            matchesTextFilter = matchesName || matchesId;
            
            // Aplicar NOT al filtro de texto
            if (notOperator) {
                matchesTextFilter = !matchesTextFilter;
            }
        }
        
        // FILTRO DE TIPO
        if (hasTypeFilter) {
            const hasSelectedType = pokemon.types.some(type => 
                AppState.selectedTypes.has(type)
            );
            
            matchesTypeFilter = hasSelectedType;
            
            // Aplicar NOT al filtro de tipo
            if (notOperator) {
                matchesTypeFilter = !matchesTypeFilter;
            }
        }
        
        // Combinar filtros con AND
        return matchesTextFilter && matchesTypeFilter;
    });
    
    renderPokemonGrid();
}

// ========================================
// RENDERIZADO
// ========================================
function renderPokemonGrid() {
    DOM.pokemonGrid.innerHTML = '';
    
    if (AppState.filteredPokemon.length === 0) {
        DOM.noResults.style.display = 'block';
        DOM.pokemonGrid.style.display = 'none';
    } else {
        DOM.noResults.style.display = 'none';
        DOM.pokemonGrid.style.display = 'grid';
        
        AppState.filteredPokemon.forEach((pokemon, index) => {
            const card = createPokemonCard(pokemon, index);
            DOM.pokemonGrid.appendChild(card);
        });
    }
    
    updateStats();
}

function createPokemonCard(pokemon, index) {
    const card = document.createElement('div');
    card.className = 'pokemon-card';
    card.style.animationDelay = `${index * 0.05}s`;
    
    const formattedId = `#${pokemon.id.toString().padStart(3, '0')}`;
    const formattedName = capitalizeFirst(pokemon.name);
    
    const typeBadges = pokemon.types.map(type => 
        `<span class="type-badge type-${type}">${capitalizeFirst(type)}</span>`
    ).join('');
    
    card.innerHTML = `
        <div class="pokemon-id">${formattedId}</div>
        <div class="pokemon-image-container">
            <img 
                src="${pokemon.sprite}" 
                alt="${formattedName}"
                class="pokemon-image"
                loading="lazy"
                onerror="this.src='data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22200%22 height=%22200%22><text x=%2250%%22 y=%2250%%22 font-size=%2220%22 text-anchor=%22middle%22 dy=%22.3em%22>❓</text></svg>'"
            >
        </div>
        <h3 class="pokemon-name">${formattedName}</h3>
        <div class="pokemon-types">
            ${typeBadges}
        </div>
    `;
    
    return card;
}

function updateStats() {
    DOM.totalPokemon.textContent = AppState.allPokemon.length;
    DOM.filteredCount.textContent = AppState.filteredPokemon.length;
    DOM.typesCount.textContent = AppState.types.length;
}

// ========================================
// UTILIDADES
// ========================================
function capitalizeFirst(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
}

// ========================================
// MANEJO DE ERRORES GLOBAL
// ========================================
window.addEventListener('error', (event) => {
    console.error('Error global capturado:', event.error);
});

window.addEventListener('unhandledrejection', (event) => {
    console.error('Promise rechazada no manejada:', event.reason);
    showError(
        'Error inesperado',
        'Ha ocurrido un error no manejado en la aplicación',
        event.reason?.message || 'Error desconocido'
    );
});

console.log('%c🎮 PokéDex - Kanto Tech ', 'background: #667eea; color: white; font-size: 20px; padding: 10px;');
console.log('%cSistema de Filtrado Avanzado Iniciado', 'color: #00d9ff; font-size: 14px;');
