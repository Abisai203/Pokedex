const express = require('express');
const fetch = require('node-fetch');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Cache para almacenar datos de Pokémon y reducir llamadas a la API
const pokemonCache = new Map();
const CACHE_DURATION = 1000 * 60 * 60; // 1 hora

// Función auxiliar para manejar errores de fetch
async function fetchWithRetry(url, retries = 3, delay = 1000) {
  for (let i = 0; i < retries; i++) {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      if (i === retries - 1) throw error;
      console.log(`Intento ${i + 1} fallido, reintentando en ${delay}ms...`);
      await new Promise(resolve => setTimeout(resolve, delay));
      delay *= 2; // Backoff exponencial
    }
  }
}

// Endpoint para obtener la lista de Pokémon
app.get('/api/pokemon', async (req, res) => {
  try {
    const limit = req.query.limit || 999;
    const cacheKey = `list_${limit}`;

    // Verificar caché
    if (pokemonCache.has(cacheKey)) {
      const cached = pokemonCache.get(cacheKey);
      if (Date.now() - cached.timestamp < CACHE_DURATION) {
        console.log('Sirviendo desde caché');
        return res.json(cached.data);
      }
    }

    console.log(`Obteniendo ${limit} Pokémon de la API...`);
    const data = await fetchWithRetry(`https://pokeapi.co/api/v2/pokemon?limit=${limit}`);

    // Guardar en caché
    pokemonCache.set(cacheKey, {
      data: data,
      timestamp: Date.now()
    });

    res.json(data);
  } catch (error) {
    console.error('Error al obtener lista de Pokémon:', error);
    res.status(500).json({
      error: 'Error al conectar con la PokéAPI',
      message: error.message,
      details: 'No se pudo obtener la lista de Pokémon. Por favor, intenta nuevamente.'
    });
  }
});

// Endpoint para obtener detalles de un Pokémon específico
app.get('/api/pokemon/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const cacheKey = `pokemon_${id}`;

    // Verificar caché
    if (pokemonCache.has(cacheKey)) {
      const cached = pokemonCache.get(cacheKey);
      if (Date.now() - cached.timestamp < CACHE_DURATION) {
        return res.json(cached.data);
      }
    }

    const data = await fetchWithRetry(`https://pokeapi.co/api/v2/pokemon/${id}`);

    // Extraer solo los datos necesarios para reducir payload
    const pokemonData = {
      id: data.id,
      name: data.name,
      types: data.types.map(t => t.type.name),
      sprite: data.sprites.other['official-artwork'].front_default || data.sprites.front_default
    };

    // Guardar en caché
    pokemonCache.set(cacheKey, {
      data: pokemonData,
      timestamp: Date.now()
    });

    res.json(pokemonData);
  } catch (error) {
    console.error(`Error al obtener Pokémon ${req.params.id}:`, error);
    res.status(500).json({
      error: 'Error al obtener detalles del Pokémon',
      message: error.message,
      pokemonId: req.params.id
    });
  }
});

// Endpoint para obtener múltiples Pokémon de forma eficiente (batch)
app.post('/api/pokemon/batch', async (req, res) => {
  try {
    const { ids } = req.body;

    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({
        error: 'Se requiere un array de IDs',
        message: 'El cuerpo de la petición debe contener un array de IDs de Pokémon'
      });
    }

    console.log(`Obteniendo batch de ${ids.length} Pokémon...`);

    // Procesar en lotes para no sobrecargar
    const BATCH_SIZE = 20;
    const results = [];
    const errors = [];

    for (let i = 0; i < ids.length; i += BATCH_SIZE) {
      const batch = ids.slice(i, i + BATCH_SIZE);
      const promises = batch.map(async (id) => {
        try {
          const cacheKey = `pokemon_${id}`;
          
          // Verificar caché primero
          if (pokemonCache.has(cacheKey)) {
            const cached = pokemonCache.get(cacheKey);
            if (Date.now() - cached.timestamp < CACHE_DURATION) {
              return cached.data;
            }
          }

          const data = await fetchWithRetry(`https://pokeapi.co/api/v2/pokemon/${id}`);
          const pokemonData = {
            id: data.id,
            name: data.name,
            types: data.types.map(t => t.type.name),
            sprite: data.sprites.other['official-artwork'].front_default || data.sprites.front_default
          };

          // Guardar en caché
          pokemonCache.set(cacheKey, {
            data: pokemonData,
            timestamp: Date.now()
          });

          return pokemonData;
        } catch (error) {
          console.error(`Error al obtener Pokémon ${id}:`, error.message);
          errors.push({ id, error: error.message });
          return null;
        }
      });

      const batchResults = await Promise.all(promises);
      results.push(...batchResults.filter(r => r !== null));

      // Pequeña pausa entre lotes para no saturar la API
      if (i + BATCH_SIZE < ids.length) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }

    res.json({
      success: true,
      total: results.length,
      pokemon: results,
      errors: errors.length > 0 ? errors : undefined
    });

  } catch (error) {
    console.error('Error en batch de Pokémon:', error);
    res.status(500).json({
      error: 'Error al procesar lote de Pokémon',
      message: error.message
    });
  }
});

// Endpoint para obtener lista de tipos de Pokémon
app.get('/api/types', async (req, res) => {
  try {
    const cacheKey = 'pokemon_types';

    // Verificar caché
    if (pokemonCache.has(cacheKey)) {
      const cached = pokemonCache.get(cacheKey);
      if (Date.now() - cached.timestamp < CACHE_DURATION) {
        return res.json(cached.data);
      }
    }

    const data = await fetchWithRetry('https://pokeapi.co/api/v2/type');
    
    // Filtrar solo los tipos principales (excluir tipos especiales como "unknown" o "shadow")
    const mainTypes = data.results
      .filter(type => !['unknown', 'shadow'].includes(type.name))
      .map(type => type.name);

    const typesData = { types: mainTypes };

    // Guardar en caché
    pokemonCache.set(cacheKey, {
      data: typesData,
      timestamp: Date.now()
    });

    res.json(typesData);
  } catch (error) {
    console.error('Error al obtener tipos:', error);
    res.status(500).json({
      error: 'Error al obtener tipos de Pokémon',
      message: error.message
    });
  }
});

// Endpoint de health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    cacheSize: pokemonCache.size
  });
});

// Servir el index.html para cualquier ruta no API
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Manejo de errores global
app.use((err, req, res, next) => {
  console.error('Error no manejado:', err);
  res.status(500).json({
    error: 'Error interno del servidor',
    message: process.env.NODE_ENV === 'production' ? 'Ha ocurrido un error inesperado' : err.message
  });
});

// Iniciar servidor
app.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════════╗
║     🎮 PokéDex Server - Kanto Tech 🎮     ║
╠════════════════════════════════════════════╣
║  Servidor corriendo en:                    ║
║  👉 http://localhost:${PORT}                  ║
║                                            ║
║  API Endpoints disponibles:                ║
║  • GET  /api/pokemon                       ║
║  • GET  /api/pokemon/:id                   ║
║  • POST /api/pokemon/batch                 ║
║  • GET  /api/types                         ║
║  • GET  /api/health                        ║
╚════════════════════════════════════════════╝
  `);
});

// Manejo de señales para cierre graceful
process.on('SIGTERM', () => {
  console.log('SIGTERM recibido, cerrando servidor...');
  server.close(() => {
    console.log('Servidor cerrado correctamente');
    process.exit(0);
  });
});
