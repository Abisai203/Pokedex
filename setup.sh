#!/bin/bash

echo "=========================================="
echo "🎮 PokéDex - Kanto Tech"
echo "Instalación y Verificación"
echo "=========================================="
echo ""

# Verificar Node.js
echo "📋 Verificando requisitos..."
echo ""

if ! command -v node &> /dev/null
then
    echo "❌ Node.js no está instalado"
    echo "Por favor instala Node.js desde https://nodejs.org/"
    exit 1
fi

echo "✅ Node.js: $(node --version)"

if ! command -v npm &> /dev/null
then
    echo "❌ npm no está instalado"
    exit 1
fi

echo "✅ npm: $(npm --version)"
echo ""

# Instalar dependencias
echo "📦 Instalando dependencias..."
npm install

if [ $? -eq 0 ]; then
    echo ""
    echo "✅ Dependencias instaladas correctamente"
    echo ""
else
    echo ""
    echo "❌ Error al instalar dependencias"
    exit 1
fi

# Instrucciones
echo "=========================================="
echo "🚀 Instalación Completada"
echo "=========================================="
echo ""
echo "Para iniciar el servidor, ejecuta:"
echo "  npm start"
echo ""
echo "Luego abre tu navegador en:"
echo "  http://localhost:3000"
echo ""
echo "=========================================="
