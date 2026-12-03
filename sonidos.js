(function () {
    'use strict';

    var catalogo = {
        pasos:             { archivo: 'pasos.mp3',                 volumen: 0.22, duracion: 445 },
        puertaAbrir:       { archivo: 'puerta_abrir.mp3',          volumen: 0.27, duracion: 1800 },
        puertaRechinido:  { archivo: 'puerta_rechinido_cc0.mp3', volumen: 0.35, duracion: 1600 },
        puertaCerrar:      { archivo: 'puerta_cerrar.mp3',         volumen: 0.48, duracion: 575 },
        interruptorTecho:  { archivo: 'interruptor_techo.mp3',     volumen: 0.43, duracion: 1334 },
        interruptorPared: { archivo: 'interruptor_pared_cc0.mp3', volumen: 0.45, duracion: 210 },
        zumbido:          { archivo: 'farol_hum.mp3',             volumen: 0.05, duracion: 9200 },
        silla:              { archivo: 'mover_silla.mp3',           volumen: 0.25, duracion: 1100 },
        interruptorMesa:   { archivo: 'interruptor_lampara.mp3',   volumen: 0.48, duracion: 300 },
        interaccionAbrir:  { archivo: 'interaccion_abrir.mp3',     volumen: 0.38, duracion: 480 },
        interaccionCerrar: { archivo: 'interaccion_cerrar.mp3',    volumen: 0.28, duracion: 889 },
        cajonAbrir:        { archivo: 'cajon_abrir_cc0.mp3',       volumen: 0.35, duracion: 2000 },
        cajonCerrar:       { archivo: 'cajon_cerrar_cc0.mp3',      volumen: 0.35, duracion: 2000 },
        tecleo:            { archivo: 'tecleo_cc0.mp3',            volumen: 0.28, duracion: 450 },
        raton:              { archivo: 'raton_cc0.mp3',             volumen: 0.28, duracion: 400 },
        manija:             { archivo: 'manija_cc0.mp3',           volumen: 0.68, duracion: 890 },
        camaraServo:       { archivo: 'camara_servo_cc0.mp3',  volumen: 0.01, duracion: 920 },
        pcEnciende:         { archivo: 'pc_encender_cc0.mp3',       volumen: 0.22, duracion: 1700 },
        pcApaga:            { archivo: 'pc_apagar_cc0.mp3',         volumen: 0.03, duracion: 120 },
        pcHum:              { archivo: 'pc_hum_cc0.mp3',            volumen: 0.01, duracion: 1740 },
        viento:             { archivo: 'viento_cc0.mp3',            volumen: 0.07, duracion: 6700 },
        relojTac:           { archivo: 'reloj_tac_cc0.mp3',         volumen: 0.08, duracion: 220, tasa: 1.15 },
        mama01:            { archivo: 'mama_01.mp3',              volumen: 0.22, duracion: 2154 },
        mama02:            { archivo: 'mama_02.mp3',              volumen: 0.22, duracion: 2454 },
        mama03:            { archivo: 'mama_03.mp3',              volumen: 0.22, duracion: 3193 }
    };

    var ContextoAudio = window.AudioContext || window.webkitAudioContext;
    var contexto = null;
    var master = null;
    var buffers = Object.create(null);
    var cargas = Object.create(null);
    var activado = false;
    var indiceUltimaVoz = -1;
    var muteado = false;
    var VOLUMEN_MASTER = 0.86;

    function crearContexto() {
        if (!ContextoAudio) return null;
        if (!contexto) {
            contexto = new ContextoAudio();
            master = contexto.createGain();
            master.gain.value = muteado ? 0 : VOLUMEN_MASTER;
            master.connect(contexto.destination);
        }
        return contexto;
    }

    function cargar(nombre) {
        if (!catalogo[nombre]) return Promise.resolve(null);
        if (buffers[nombre]) return Promise.resolve(buffers[nombre]);
        if (cargas[nombre]) return cargas[nombre];
        var ctx = crearContexto();
        if (!ctx) return Promise.resolve(null);
        cargas[nombre] = fetch('assets/sonidos/' + catalogo[nombre].archivo)
            .then(function (respuesta) {
                if (!respuesta.ok) throw new Error('HTTP ' + respuesta.status);
                return respuesta.arrayBuffer();
            })
            .then(function (datos) { return ctx.decodeAudioData(datos); })
            .then(function (buffer) {
                buffers[nombre] = buffer;
                catalogo[nombre].duracion = Math.round(buffer.duration * 1000);
                return buffer;
            })
            .catch(function (error) {
                console.warn('CADUCO: no se pudo cargar el audio ' + nombre + ':', error);
                return null;
            });
        return cargas[nombre];
    }

    function precargar() {
        if (!crearContexto()) return;
        // Críticos primero (ambiente + tac del reloj que suena en la intro).
        // El resto se escalona para no competir con la descarga/compilación
        // de modelos justo antes de la animación de levantarse.
        var criticos = ['viento', 'zumbido', 'relojTac'];
        criticos.forEach(cargar);
        var resto = Object.keys(catalogo).filter(function (n) {
            return criticos.indexOf(n) === -1;
        });
        resto.forEach(function (nombre, i) {
            window.setTimeout(function () { cargar(nombre); }, 400 + i * 250);
        });
    }

    function esperarCriticos(tiempoMaximo) {
        var criticos = ['viento', 'zumbido', 'relojTac'];
        var espera = criticos.map(function (n) { return cargar(n); });
        var limite = new Promise(function (resolver) {
            window.setTimeout(resolver, tiempoMaximo || 6000);
        });
        return Promise.race([
            Promise.all(espera),
            limite
        ]);
    }

    function activar() {
        var ctx = crearContexto();
        if (!ctx) return;
        if (ctx.state === 'running') {
            activado = true;
            // Viento de fondo, incluso en el menú.
            iniciarLoop('viento');
            return;
        }
        ctx.resume().then(function () {
            activado = ctx.state === 'running';
            if (activado) iniciarLoop('viento');
        })
            .catch(function () { activado = false; });
    }

    // Ambiente del juego por defecto: viento + reloj + zumbido del farol
    // (la luz arranca prendida). Sin clicks: solo COMENZAR lo arranca.
    function iniciarAmbiente() {
        iniciarLoop('viento');
        iniciarLoop('zumbido');
    }

    function reproducirBuffer(nombre, buffer) {
        if (!buffer || !contexto || contexto.state !== 'running') return false;
        var efecto = contexto.createBufferSource();
        var volumen = contexto.createGain();
        efecto.buffer = buffer;
        if (catalogo[nombre].tasa) efecto.playbackRate.value = catalogo[nombre].tasa;
        volumen.gain.value = catalogo[nombre].volumen;
        efecto.connect(volumen);
        volumen.connect(master);
        efecto.onended = function () {
            try { efecto.disconnect(); volumen.disconnect(); } catch (error) {}
        };
        efecto.start(0);
        return true;
    }

    function reproducir(nombre) {
        if (!catalogo[nombre]) return false;
        if (!contexto || contexto.state !== 'running') {
            return false;
        }
        if (buffers[nombre]) return reproducirBuffer(nombre, buffers[nombre]);
        cargar(nombre);
        return false;
    }

    function duracion(nombre) {
        return catalogo[nombre] ? catalogo[nombre].duracion : 0;
    }

    function actualizarOyente() {
        // El oyente es el jugador (cámara principal): posición y mirada.
        var cam = document.getElementById('camara-principal');
        if (!cam || !contexto || !contexto.listener) return;
        var l = contexto.listener;
        var p = new THREE.Vector3();
        cam.object3D.getWorldPosition(p);
        var dir = new THREE.Vector3(0, 0, -1);
        dir.applyQuaternion(cam.object3D.getWorldQuaternion(new THREE.Quaternion()));
        if (l.positionX) {
            l.positionX.value = p.x;
            l.positionY.value = p.y;
            l.positionZ.value = p.z;
            l.forwardX.value = dir.x;
            l.forwardY.value = dir.y;
            l.forwardZ.value = dir.z;
            l.upX.value = 0;
            l.upY.value = 1;
            l.upZ.value = 0;
        } else {
            l.setPosition(p.x, p.y, p.z);
            l.setOrientation(dir.x, dir.y, dir.z, 0, 1, 0);
        }
    }

    var ruidoBuffer = null;

    function bufferRuido() {
        if (ruidoBuffer) return ruidoBuffer;
        var len = contexto.sampleRate;
        ruidoBuffer = contexto.createBuffer(1, len, contexto.sampleRate);
        var d = ruidoBuffer.getChannelData(0);
        for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        return ruidoBuffer;
    }

    function curvaSaturacion(k) {
        var n = 256, curva = new Float32Array(n);
        for (var i = 0; i < n; i++) {
            var x = i / (n - 1) * 2 - 1;
            curva[i] = Math.tanh(k * x) / Math.tanh(k);
        }
        return curva;
    }

    function fijarPosicion(nodo, pos) {
        if (nodo.positionX) {
            nodo.positionX.value = pos.x;
            nodo.positionY.value = pos.y;
            nodo.positionZ.value = pos.z;
        } else {
            nodo.setPosition(pos.x, pos.y, pos.z);
        }
    }

    // Reproduce un sonido como si saliera de una posición del cuarto
    // (ej. la voz de mamá desde la cámara de seguridad).
    function reproducirPosicional(nombre, pos) {
        if (!catalogo[nombre]) return false;
        if (!contexto || contexto.state !== 'running') return false;
        var buffer = buffers[nombre];
        if (!buffer) {
            cargar(nombre);
            return false;
        }
        actualizarOyente();
        var efecto = contexto.createBufferSource();
        efecto.buffer = buffer;
        if (catalogo[nombre].tasa) efecto.playbackRate.value = catalogo[nombre].tasa;
        // Color de parlantito de cámara: sin graves ni brillo, con ripeo leve.
        var pasaAltos = contexto.createBiquadFilter();
        pasaAltos.type = 'highpass';
        pasaAltos.frequency.value = 1100;
        var pasaBajos = contexto.createBiquadFilter();
        pasaBajos.type = 'lowpass';
        pasaBajos.frequency.value = 1800;
        var saturador = contexto.createWaveShaper();
        saturador.curve = curvaSaturacion(16.0);
        saturador.oversample = '2x';
        var paneo = contexto.createPanner();
        paneo.panningModel = 'HRTF';
        paneo.distanceModel = 'inverse';
        paneo.refDistance = 1.2;
        paneo.maxDistance = 25;
        paneo.rolloffFactor = 1.4;
        fijarPosicion(paneo, pos);
        var volumen = contexto.createGain();
        volumen.gain.value = catalogo[nombre].volumen * 1.4;
        efecto.connect(pasaAltos);
        pasaAltos.connect(pasaBajos);
        pasaBajos.connect(saturador);
        saturador.connect(paneo);
        paneo.connect(volumen);
        volumen.connect(master);
        // Fritura de estática en la misma posición, solo mientras habla.
        var ruido = contexto.createBufferSource();
        ruido.buffer = bufferRuido();
        ruido.loop = true;
        var bpRuido = contexto.createBiquadFilter();
        bpRuido.type = 'bandpass';
        bpRuido.frequency.value = 1600;
        bpRuido.Q.value = 0.7;
        var gRuido = contexto.createGain();
        gRuido.gain.value = 0.05;
        ruido.connect(bpRuido);
        bpRuido.connect(gRuido);
        gRuido.connect(paneo);
        efecto.onended = function () {
            try { ruido.stop(0); } catch (errorRuido) {}
            try {
                efecto.disconnect();
                pasaAltos.disconnect();
                pasaBajos.disconnect();
                saturador.disconnect();
                ruido.disconnect();
                bpRuido.disconnect();
                gRuido.disconnect();
                paneo.disconnect();
                volumen.disconnect();
            } catch (error) {}
        };
        efecto.start(0);
        ruido.start(0);
        return true;
    }

    function vozAleatoria() {
        // mama03 queda reservada para el final.
        var opciones = ['mama01', 'mama02'];
        var i = Math.floor(Math.random() * opciones.length);
        if (i === indiceUltimaVoz) i = (i + 1 + Math.floor(Math.random() * 2)) % opciones.length;
        indiceUltimaVoz = i;
        return opciones[i];
    }

    function setMute(m) {
        muteado = !!m;
        if (master) master.gain.value = muteado ? 0 : VOLUMEN_MASTER;
        var boton = document.getElementById('btn-mute');
        if (boton) boton.textContent = muteado ? 'SONIDO OFF' : 'SONIDO ON';
        return muteado;
    }

    // Pausa global: silencia el master sin tocar los loops (siguen
    // corriendo en silencio y se escuchan al reanudar).
    function pausarAudio(pausar) {
        if (!master) return false;
        master.gain.value = (pausar || muteado) ? 0 : VOLUMEN_MASTER;
        return true;
    }

    var nodosLoop = Object.create(null);
    // Loops que el juego quiere sonando. Si se pide detener mientras el
    // arranque sigue pendiente (carga o resume del contexto), el reintento
    // async se aborta y no queda un loop huérfano sonando para siempre.
    var loopsDeseados = Object.create(null);

    function iniciarLoop(nombre) {
        if (!catalogo[nombre]) return false;
        loopsDeseados[nombre] = true;
        if (nodosLoop[nombre]) return true;
        if (!contexto) {
            if (!crearContexto()) return false;
        }
        if (contexto.state !== 'running') {
            try {
                contexto.resume().then(function () {
                    if (!loopsDeseados[nombre] || nodosLoop[nombre]) return;
                    iniciarLoop(nombre);
                }).catch(function () {});
            } catch (error) {}
            return false;
        }
        var buffer = buffers[nombre];
        if (!buffer) {
            cargar(nombre).then(function (b) {
                if (!b || !loopsDeseados[nombre] || nodosLoop[nombre]) return;
                iniciarLoop(nombre);
            });
            return false;
        }
        var fuente = contexto.createBufferSource();
        fuente.buffer = buffer;
        fuente.loop = true;
        var vol = contexto.createGain();
        vol.gain.value = catalogo[nombre].volumen;
        fuente.connect(vol);
        vol.connect(master);
        fuente.start(0);
        nodosLoop[nombre] = { fuente: fuente, volumen: vol };
        return true;
    }

    function detenerLoop(nombre) {
        delete loopsDeseados[nombre];
        var n = nodosLoop[nombre];
        if (!n) return false;
        delete nodosLoop[nombre];
        try { n.fuente.stop(0); } catch (error) {}
        try { n.fuente.disconnect(); n.volumen.disconnect(); } catch (error2) {}
        return true;
    }

    function cablearBotonMute() {
        var boton = document.getElementById('btn-mute');
        if (!boton || boton.dataset.caducoCableado) return;
        boton.dataset.caducoCableado = '1';
        boton.addEventListener('click', function (e) {
            if (e.stopPropagation) e.stopPropagation();
            activar();
            setMute(!muteado);
        });
        boton.textContent = muteado ? 'SONIDO OFF' : 'SONIDO ON';
    }

    window.CADUCOSonidos = {
        reproducir: reproducir,
        reproducirPosicional: reproducirPosicional,
        duracion: duracion,
        vozAleatoria: vozAleatoria,
        activar: activar,
        iniciarLoop: iniciarLoop,
        detenerLoop: detenerLoop,
        iniciarAmbiente: iniciarAmbiente,
        pausarAudio: pausarAudio,
        esperarCriticos: esperarCriticos,
        setMute: setMute,
        alternarMute: function () { return setMute(!muteado); },
        estaMuteado: function () { return muteado; },
        estaActivo: function () { return !!(contexto && contexto.state === 'running'); }
    };

    document.addEventListener('DOMContentLoaded', precargar);
    document.addEventListener('DOMContentLoaded', cablearBotonMute);
    document.addEventListener('pointerdown', activar, { passive: true });
    document.addEventListener('keydown', activar);
})();
