AFRAME.registerComponent('pov-caduco', {
    init: function () {
        var componente = this;
        this.activo = false;
        this.enIntro = false;
        this.camara = document.getElementById('camara-principal');
        this.techo = document.getElementById('techo-pov');
        this.techoAnexo = document.getElementById('techo-anexo-pov');
        this.paredFrontal = document.getElementById('pared-frontal-pov');
        this.paredFrontalAnexo = document.getElementById('pared-frontal-anexo');
        this.teclas = Object.create(null);
        this.botones = Object.create(null);
        this.yaw = 0.45;
        this.pitch = 0.22;
        this.arrastrando = false;
        this.idPuntero = null;
        this.ultimoX = 0;
        this.ultimoY = 0;
        this.controlesTactiles = [];
        this.velocidad = 1.15;
        this.ultimoPaso = -Infinity;
        this.cadenciaPasos = 440;
        this.introInicio = null;
        this.introDuracion = 4200;
        // Sensibilidad de giro al arrastrar (rad por píxel). Valor anterior 0.0034 (muy alta).
        this.sensibilidadMirada = 0.0018;
        // En PC (mouse + hover) la cámara sigue al cursor sin arrastrar.
        // En celular / táctil se mantiene el arrastrar con el dedo.
        this.esPC = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
        // Bloqueo de puntero (pointer lock): giro 360° ilimitado en PC.
        this.bloqueado = false;
        this.bordeX = null;
        this.bordeY = null;
        // Velocidad de giro automático al apoyar el cursor en el borde (rad/s).
        this.velocidadBorde = 1.4;
        this.margenBorde = 70;

        this.animacion = null;

        this.apuntarA = function (objetivo, duracion) {
            var pos = componente.camara.object3D.position;
            var dx = objetivo.x - pos.x;
            var dy = objetivo.y - pos.y;
            var dz = objetivo.z - pos.z;
            var yawD = Math.atan2(-dx, -dz);
            var pitchD = Math.atan2(dy, Math.hypot(dx, dz));
            pitchD = Math.max(-1.14, Math.min(1.14, pitchD));
            // Camino más corto real: atan2 normaliza aunque yaw haya dado
            // muchas vueltas (el % de JS falla con dividendos negativos).
            var dYaw = Math.atan2(
                Math.sin(yawD - componente.yaw),
                Math.cos(yawD - componente.yaw)
            );
            componente.animacion = {
                desdeYaw: componente.yaw,
                deltaYaw: dYaw,
                desdePitch: componente.pitch,
                hastaPitch: pitchD,
                inicio: window.performance.now(),
                duracion: duracion || 2000
            };
        };

        this.alTeclaBajar = function (e) {
            if (window.CADUCO_BLOQUEO || window.CADUCO_PAUSA) return;
            var tag = e.target && e.target.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
            if (!componente.activo || componente.visorAbierto() || componente.enIntro) return;
            if (componente.esTeclaMovimiento(e.code)) {
                e.preventDefault();
                componente.teclas[e.code] = true;
            }
        };
        this.alTeclaSubir = function (e) { delete componente.teclas[e.code]; };
        this.alPerderFoco = function () {
            componente.teclas = Object.create(null);
            componente.botones = Object.create(null);
            componente.arrastrando = false;
            componente.idPuntero = null;
        };
        this.alVisibilidad = function () { if (document.hidden) componente.alPerderFoco(); };

        window.addEventListener('keydown', this.alTeclaBajar);
        window.addEventListener('keyup', this.alTeclaSubir);
        window.addEventListener('blur', this.alPerderFoco);
        document.addEventListener('visibilitychange', this.alVisibilidad);

        var botones = document.querySelectorAll('[data-pov-direccion]');
        Array.prototype.forEach.call(botones, function (boton) {
            var direccion = boton.getAttribute('data-pov-direccion');
            var bajar = function (e) {
                if (!componente.activo || componente.enIntro) return;
                e.preventDefault();
                componente.botones[direccion] = true;
                if (boton.setPointerCapture) {
                    try { boton.setPointerCapture(e.pointerId); } catch (error) {}
                }
            };
            var subir = function (e) { e.preventDefault(); componente.botones[direccion] = false; };
            boton.addEventListener('pointerdown', bajar);
            boton.addEventListener('pointerup', subir);
            boton.addEventListener('pointercancel', subir);
            boton.addEventListener('lostpointercapture', subir);
            componente.controlesTactiles.push({ boton: boton, bajar: bajar, subir: subir });
        });

        this.alPunteroBajar = function (e) {
            if (window.CADUCO_FIN || window.CADUCO_BLOQUEO || window.CADUCO_PAUSA) return;
            if (!componente.activo || componente.enIntro || componente.visorAbierto()) return;
            if (e.button !== 0) return;
            // En PC: clic sobre la escena = bloquear puntero para giro 360° ilimitado.
            // Estando bloqueado, el clic interactúa con lo que se mira al centro.
            if (componente.esPC && (!e.pointerType || e.pointerType === 'mouse')) {
                componente.ultimoX = e.clientX;
                componente.ultimoY = e.clientY;
                if (componente.bloqueado) {
                    componente.interactuarCentro();
                    return;
                }
                componente.solicitarBloqueo();
                return;
            }
            componente.arrastrando = true;
            componente.idPuntero = e.pointerId;
            componente.ultimoX = e.clientX;
            componente.ultimoY = e.clientY;
        };
        this.alPunteroMover = function (e) {
            if (!componente.activo || componente.enIntro) return;
            if (componente.visorAbierto()) return;
            // PC bloqueado o libre: la cámara sigue al cursor sin arrastrar (relativo).
            // Con bloqueo el giro es ilimitado (movementX no se frena en el borde).
            // Sin bloqueo se combina con giro por bordes (ver tick) para el 360°.
            if (componente.esPC && (!e.pointerType || e.pointerType === 'mouse' || componente.bloqueado)) {
                var mdx, mdy;
                if (typeof e.movementX === 'number' && typeof e.movementY === 'number') {
                    mdx = e.movementX;
                    mdy = e.movementY;
                    componente.ultimoX = e.clientX;
                    componente.ultimoY = e.clientY;
                } else {
                    mdx = e.clientX - componente.ultimoX;
                    mdy = e.clientY - componente.ultimoY;
                    componente.ultimoX = e.clientX;
                    componente.ultimoY = e.clientY;
                }
                if (typeof e.clientX === 'number') {
                    componente.bordeX = e.clientX;
                    componente.bordeY = e.clientY;
                }
                if (!mdx && !mdy) return;
                componente.yaw -= mdx * componente.sensibilidadMirada;
                componente.pitch -= mdy * componente.sensibilidadMirada;
                componente.pitch = Math.max(-1.14, Math.min(1.14, componente.pitch));
                componente.aplicarOrientacion();
                return;
            }
            // Táctil / resto: solo mirar mientras se arrastra con el dedo.
            if (!componente.arrastrando || componente.idPuntero !== e.pointerId) return;
            var dx = e.clientX - componente.ultimoX;
            var dy = e.clientY - componente.ultimoY;
            componente.ultimoX = e.clientX;
            componente.ultimoY = e.clientY;
            componente.yaw -= dx * componente.sensibilidadMirada;
            componente.pitch -= dy * componente.sensibilidadMirada;
            componente.pitch = Math.max(-1.14, Math.min(1.14, componente.pitch));
            componente.aplicarOrientacion();
        };
        this.alPunteroSoltar = function (e) {
            if (componente.idPuntero === e.pointerId) {
                componente.arrastrando = false;
                componente.idPuntero = null;
            }
        };
        this.alContexto = function (e) { if (componente.activo) e.preventDefault(); };

        var conectarCanvas = function () {
            if (componente.canvasConectado || !componente.el.canvas) return;
            var canvas = componente.el.canvas;
            componente.canvas = canvas;
            componente.canvasConectado = true;
            canvas.addEventListener('pointerdown', componente.alPunteroBajar);
            canvas.addEventListener('pointermove', componente.alPunteroMover);
            canvas.addEventListener('pointerup', componente.alPunteroSoltar);
            canvas.addEventListener('pointercancel', componente.alPunteroSoltar);
            canvas.addEventListener('contextmenu', componente.alContexto);
        };
        if (this.el.canvas) conectarCanvas();
        else this.el.addEventListener('render-target-loaded', conectarCanvas);

        // Pointer lock: giro 360° ilimitado en PC.
        this.alCambioBloqueo = function () {
            var bloqueado = document.pointerLockElement === componente.canvas;
            componente.bloqueado = bloqueado;
            document.body.classList.toggle('pov-bloqueado', bloqueado);
            if (!bloqueado) {
                componente.apuntando = false;
                document.body.classList.remove('pov-apunta');
            }
            try { componente.actualizarRaycasterCursor(); } catch (err) {}
            componente.actualizarAyuda();
        };
        this.alErrorBloqueo = function () {
            componente.bloqueado = false;
            document.body.classList.remove('pov-bloqueado');
        };
        if (document.addEventListener) {
            document.addEventListener('pointerlockchange', this.alCambioBloqueo);
            document.addEventListener('pointerlockerror', this.alErrorBloqueo);
            // Con bloqueo, algunos navegadores envían mousemove al documento.
            document.addEventListener('mousemove', function (e) {
                if (!componente.bloqueado) return;
                componente.alPunteroMover(e);
            });
            // Ventanas (visor / pausa): al abrir se muestra el cursor
            // (se suelta el bloqueo); al cerrar se oculta (se re-bloquea).
            // Se hace por evento y en el mismo gesto del click para que el
            // navegador permita el requestPointerLock.
            this.alVisorAbierto = function () { componente.salirBloqueo(); };
            this.alVisorCerrado = function () { componente.solicitarBloqueo(); };
            this.alPausaAbierta = function () { componente.salirBloqueo(); };
            this.alPausaCerrada = function () { componente.solicitarBloqueo(); };
            document.addEventListener('caduco-visor-abierto', this.alVisorAbierto);
            document.addEventListener('caduco-visor-cerrado', this.alVisorCerrado);
            document.addEventListener('caduco-pausa-abierta', this.alPausaAbierta);
            document.addEventListener('caduco-pausa-cerrada', this.alPausaCerrada);
        }

        // El juego arranca desde el menú (botón COMENZAR), no solo.
        this.alComenzar = function () { componente.entrar(); };
        this.el.addEventListener('caduco-comenzar', this.alComenzar);
    },

    esTeclaMovimiento: function (codigo) {
        return ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].indexOf(codigo) !== -1;
    },

    visorAbierto: function () {
        var visor = document.getElementById('visor-foto-overlay');
        return !!(visor && visor.classList.contains('activo'));
    },

    actualizarAyuda: function () {
        var ayuda = document.getElementById('pov-ayuda');
        if (!ayuda) return;
        if (!this.esPC) {
            ayuda.textContent = 'Arrastrá para mirar. Tocá los objetos para explorar. Movete con las flechas de la esquina.';
            return;
        }
        ayuda.textContent = this.bloqueado
            ? 'Click para interactuar con lo que mirás. ESC para soltar el mouse. Movete con WASD o flechas.'
            : 'Mové el mouse para mirar. Apoyá el cursor en el borde para girar 360°. Click en la escena para bloquear y girar libre. Click en objetos para explorar. WASD o flechas para moverte.';
    },

    solicitarBloqueo: function () {
        if (!this.esPC || !this.canvas || this.bloqueado) return;
        // No bloquear durante intro / visor / pausa / final.
        if (this.enIntro || this.visorAbierto() || window.CADUCO_PAUSA || window.CADUCO_FIN) return;
        var canvas = this.canvas;
        try {
            if (canvas.requestPointerLock) {
                var r = canvas.requestPointerLock();
                if (r && r.catch) r.catch(function () {});
            }
        } catch (err) {}
    },

    salirBloqueo: function () {
        try {
            if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
        } catch (err) {}
        this.bloqueado = false;
        if (document.body) document.body.classList.remove('pov-bloqueado');
        try { this.actualizarRaycasterCursor(); } catch (err2) {}
    },

    direccionMirada: function (vec) {
        // Dirección real de vista a partir de yaw/pitch (orden YXZ).
        // No se usa object3D.getWorldDirection porque el entity no es la
        // cámara THREE (devolvería +Z, o sea hacia atrás).
        var v = vec || new THREE.Vector3();
        var cp = Math.cos(this.pitch);
        v.set(
            -Math.sin(this.yaw) * cp,
            Math.sin(this.pitch),
            -Math.cos(this.yaw) * cp
        );
        return v;
    },

    objetivoAlCentro: function () {
        var escena = this.el.sceneEl;
        if (!escena || !this.camara) return null;
        var pos = new THREE.Vector3();
        this.camara.object3D.getWorldPosition(pos);
        var dir = this.direccionMirada(new THREE.Vector3());
        var ray = new THREE.Raycaster(pos, dir, 0.05, 15);
        var nodos = Array.prototype.slice.call(document.querySelectorAll('.interactivo'));
        var blancos = [];
        nodos.forEach(function (el) {
            if (!el.object3D) return;
            var visible = true;
            var p = el;
            while (p) {
                if (p.getAttribute) {
                    var v = p.getAttribute('visible');
                    if (v === false || v === 'false') { visible = false; break; }
                }
                if (p.object3D && p.object3D.visible === false) { visible = false; break; }
                p = p.parentEl;
            }
            if (visible) blancos.push(el.object3D);
        });
        if (!blancos.length) return null;
        var choques = ray.intersectObjects(blancos, true);
        for (var i = 0; i < choques.length; i++) {
            var o = choques[i].object;
            while (o) {
                if (o.el && o.el.classList && o.el.classList.contains('interactivo')) {
                    return { el: o.el, distancia: choques[i].distance };
                }
                o = o.parent;
            }
        }
        return null;
    },

    actualizarApuntado: function (tiempo) {
        // Resalta el punto cuando se apunta a algo interactuable (solo bloqueado).
        if (!this.bloqueado || !this.activo || this.enIntro) {
            if (this.apuntando) {
                this.apuntando = false;
                if (document.body) document.body.classList.remove('pov-apunta');
            }
            return;
        }
        if (tiempo - (this.ultimoApuntado || -Infinity) < 120) return;
        this.ultimoApuntado = tiempo;
        var obj = null;
        try { obj = this.objetivoAlCentro(); } catch (err) { obj = null; }
        var hay = !!obj;
        if (hay !== this.apuntando) {
            this.apuntando = hay;
            if (document.body) document.body.classList.toggle('pov-apunta', hay);
        }
    },

    actualizarRaycasterCursor: function () {
        // Con bloqueo, el cursor de A-Frame (rayOrigin: mouse) queda con el
        // mouse congelado y dispararía clicks sobre lo que haya bajo esa
        // posición invisible. Se desactiva y solo vale la mira central.
        var escena = this.el.sceneEl;
        if (!escena) return;
        try {
            if (this.bloqueado) {
                escena.setAttribute('raycaster', 'objects', '.pov-nada-bloqueado');
            } else {
                escena.setAttribute('raycaster', 'objects', '.interactivo');
            }
        } catch (err) {}
    },

    interactuarCentro: function () {
        // Con puntero bloqueado no hay cursor: se interactúa con lo del centro.
        if (window.CADUCO_FIN || window.CADUCO_BLOQUEO || window.CADUCO_PAUSA) return;
        if (!this.activo || this.enIntro || this.visorAbierto()) return;
        var hallado = null;
        try { hallado = this.objetivoAlCentro(); } catch (err) { hallado = null; }
        if (!hallado) return;
        var destino = hallado.el;
        // UN solo disparo, sin burbujear: los listeners están directo en el
        // .interactivo. No se sintetiza MouseEvent ni .click() porque el
        // cursor de la escena los interceptaría y duplicaría la interacción.
        try {
            if (typeof destino.emit === 'function') destino.emit('click', { pointerLocked: true }, false);
        } catch (err) {}
    },

    mensaje: function (texto) {
        if (window.CADUCOUI && window.CADUCOUI.mensaje) window.CADUCOUI.mensaje(texto);
    },

    entrar: function () {
        if (this.activo || !this.camara) return;
        this.activo = true;
        this.alPerderFoco();
        document.body.classList.add('modo-pov');
        // Texto de ayuda según dispositivo y bloqueo.
        try { this.actualizarRaycasterCursor(); } catch (err) {}
        this.actualizarAyuda();
        if (this.techo) this.techo.setAttribute('visible', true);
        if (this.techoAnexo) this.techoAnexo.setAttribute('visible', true);
        if (this.paredFrontal) this.paredFrontal.setAttribute('visible', true);
        if (this.paredFrontalAnexo) this.paredFrontalAnexo.setAttribute('visible', true);
        this.camara.setAttribute('camera', 'fov', 74);
        this.desdePos = new THREE.Vector3(-0.98, 0.79, -4.24);
        this.hastaPos = new THREE.Vector3(-0.98, 1.46, -4.24);
        this.yawInicio = Math.PI; // pies hacia pared nueva (+Z), cabeza junto a cabecera.
        this.pitchInicio = 1.48;   // casi totalmente hacia arriba.
        this.yawMuro = Math.PI;   // se incorpora y sigue mirando pared nueva.
        this.pitchMuro = 0.08;     // ya incorporado, casi al horizonte.
        this.yawFinal = 4.56;    // giro corto desde la pared nueva hacia la puerta.
        this.pitchFinal = -0.10;
        this.camara.object3D.position.copy(this.desdePos);
        this.yaw = this.yawInicio;
        this.pitch = this.pitchInicio;
        this.aplicarOrientacion();
        this.enIntro = true;
        this.introInicio = null;
        this.mensaje('Abro los ojos. El techo... otra vez esta habitación.');
    },

    aplicarOrientacion: function () {
        if (!this.camara) return;
        this.camara.object3D.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    },

    actualizarIntro: function (tiempo) {
        if (this.introInicio === null) this.introInicio = tiempo;
        var t = Math.max(0, Math.min(1, (tiempo - this.introInicio) / this.introDuracion));
        if (t >= 1) {
            this.enIntro = false;
            this.camara.object3D.position.copy(this.hastaPos);
            this.yaw = this.yawFinal;
            this.pitch = this.pitchFinal;
            this.aplicarOrientacion();
            this.mensaje('Me incorporo y miro hacia la puerta. Puedo moverme.');
            return;
        }

        // Secuencia en tres etapas:
        // 1) quieto, acostado, mirando el techo.
        // 2) se incorpora y baja la vista mirando hacia el frente.
        // 3) ya sentado, gira la cabeza hasta mirar la puerta.
        var hold = 0.18;
        var faseMuroFin = 0.62;
        if (t <= hold) {
            this.camara.object3D.position.copy(this.desdePos);
            this.yaw = this.yawInicio;
            this.pitch = this.pitchInicio;
            this.aplicarOrientacion();
            return;
        }

        var kPos, kGiro;
        if (t <= faseMuroFin) {
            kPos = (t - hold) / (faseMuroFin - hold);
            kPos = kPos * kPos * (3 - 2 * kPos);
            this.camara.object3D.position.lerpVectors(this.desdePos, this.hastaPos, kPos);
            this.yaw = this.yawInicio + (this.yawMuro - this.yawInicio) * kPos;
            this.pitch = this.pitchInicio + (this.pitchMuro - this.pitchInicio) * kPos;
        } else {
            this.camara.object3D.position.copy(this.hastaPos);
            kGiro = (t - faseMuroFin) / (1 - faseMuroFin);
            kGiro = kGiro * kGiro * (3 - 2 * kGiro);
            this.yaw = this.yawMuro + (this.yawFinal - this.yawMuro) * kGiro;
            this.pitch = this.pitchMuro + (this.pitchFinal - this.pitchMuro) * kGiro;
        }
        this.aplicarOrientacion();
    },

    posicionPermitida: function (x, z) {
        var radio = 0.14;
        // El pasillo detrás de la puerta es decorado: nunca se puede atravesar.
        if (x < -1.75 || x > 1.72 || z < -5.48 || z > -1.40) return false;

        // El protagonista despierta dentro de la cama. Se le permite salir,
        // pero se impide regresar a atravesarla una vez que llega al suelo.
        var camaMinX = -1.95 - radio;
        var camaMaxX = -0.55 + radio;
        var camaMinZ = -5.50 - radio;
        var camaMaxZ = -3.50 + radio;
        var origen = this.camara.object3D.position;
        var origenEnCama = origen.x > camaMinX && origen.x < camaMaxX &&
                           origen.z > camaMinZ && origen.z < camaMaxZ;
        var destinoEnCama = x > camaMinX && x < camaMaxX &&
                            z > camaMinZ && z < camaMaxZ;
        if (destinoEnCama && !origenEnCama) return false;
        if (x > 0.39 - radio && x < 1.80 + radio && z > -5.64 - radio && z < -4.97 + radio) return false;
        var silla = document.getElementById('silla');
        if (silla) {
            var p = silla.object3D.position;
            // Igual que la cama: si la silla quedó sobre el jugador, se le permite
            // salir caminando, pero no se puede volver a entrar mientras la ocupe.
            var origenEnSilla = Math.abs(origen.x - p.x) < 0.28 + radio &&
                                Math.abs(origen.z - p.z) < 0.29 + radio;
            var destinoEnSilla = Math.abs(x - p.x) < 0.28 + radio &&
                                 Math.abs(z - p.z) < 0.29 + radio;
            if (destinoEnSilla && !origenEnSilla) return false;
        }
        return true;
    },

    tick: function (tiempo, delta) {
        if (window.CADUCO_FIN) {
            if (this.bloqueado) this.salirBloqueo();
            return;
        }
        if (window.CADUCO_PAUSA) {
            // Pausa abierta: se muestra el cursor para usar los botones.
            if (this.bloqueado) this.salirBloqueo();
            this.teclas = Object.create(null);
            this.botones = Object.create(null);
            this.arrastrando = false;
            if (this.enIntro && typeof delta === 'number') this.introInicio += delta;
            return;
        }
        if (!this.activo || !this.camara) return;
        // Con visor abierto se suelta el bloqueo para poder usar el cursor.
        if (this.visorAbierto()) {
            if (this.bloqueado) this.salirBloqueo();
            return;
        }
        // Encuadre automático del final: interpola la mirada y bloquea el input.
        if (this.animacion) {
            var a = this.animacion;
            var t = Math.min(1, (window.performance.now() - a.inicio) / a.duracion);
            var k = t * t * (3 - 2 * t);
            this.yaw = a.desdeYaw + a.deltaYaw * k;
            this.pitch = a.desdePitch + (a.hastaPitch - a.desdePitch) * k;
            this.aplicarOrientacion();
            if (t >= 1) this.animacion = null;
            return;
        }
        if (window.CADUCO_BLOQUEO) return;
        if (this.enIntro) {
            // Si un frame se traba (compilación tardía, GC, decode de audio),
            // el tiempo absoluto pegaría un salto y la intro "saltaría".
            // Se absorbe el excedente estirando la intro: se ralentiza en
            // vez de saltar.
            if (typeof delta === 'number' && delta > 60 && this.introInicio !== null) {
                this.introInicio += delta - 50;
            }
            this.actualizarIntro(tiempo);
            return;
        }
        // Giro por bordes (solo PC sin bloqueo): permite dar la vuelta 360°
        // sin que el cursor se salga de la pantalla. Apoyar el cursor en el
        // borde izquierdo/derecho sigue girando; arriba/abajo inclina.
        if (this.esPC && !this.bloqueado && this.bordeX !== null && !window.CADUCO_BLOQUEO) {
            var dtBorde = Math.min(Math.max(delta || 0, 0) / 1000, 0.05);
            var ancho = window.innerWidth || 1280;
            var alto = window.innerHeight || 720;
            var giroX = 0;
            var giroY = 0;
            if (this.bordeX <= this.margenBorde) giroX = 1;
            else if (this.bordeX >= ancho - this.margenBorde) giroX = -1;
            if (this.bordeY <= this.margenBorde) giroY = 1;
            else if (this.bordeY >= alto - this.margenBorde) giroY = -1;
            if (giroX || giroY) {
                this.yaw += giroX * this.velocidadBorde * dtBorde;
                this.pitch += giroY * this.velocidadBorde * 0.6 * dtBorde;
                this.pitch = Math.max(-1.14, Math.min(1.14, this.pitch));
                this.aplicarOrientacion();
            }
        }
        var adelante = (this.teclas.KeyW || this.teclas.ArrowUp || this.botones.adelante ? 1 : 0) -
                       (this.teclas.KeyS || this.teclas.ArrowDown || this.botones.atras ? 1 : 0);
        var lateral = (this.teclas.KeyD || this.teclas.ArrowRight || this.botones.derecha ? 1 : 0) -
                      (this.teclas.KeyA || this.teclas.ArrowLeft || this.botones.izquierda ? 1 : 0);
        // Resaltado del punto al apuntar (funciona quieto, sin moverse).
        try { this.actualizarApuntado(tiempo); } catch (err) {}
        if (!adelante && !lateral) return;
        var longitud = Math.sqrt(adelante * adelante + lateral * lateral);
        adelante /= longitud;
        lateral /= longitud;
        var dt = Math.min(Math.max(delta || 0, 0) / 1000, 0.05);
        var paso = this.velocidad * dt;
        var x = this.camara.object3D.position.x;
        var z = this.camara.object3D.position.z;
        var origenX = x;
        var origenZ = z;
        var dx = (-Math.sin(this.yaw) * adelante + Math.cos(this.yaw) * lateral) * paso;
        var dz = (-Math.cos(this.yaw) * adelante - Math.sin(this.yaw) * lateral) * paso;
        if (this.posicionPermitida(x + dx, z)) x += dx;
        if (this.posicionPermitida(x, z + dz)) z += dz;
        this.camara.object3D.position.set(x, this.camara.object3D.position.y, z);

        // Solo suenan pasos cuando la cámara se desplazó de verdad.
        // Al empujar una pared u otro obstáculo, no se reproducen.
        if ((Math.abs(x - origenX) + Math.abs(z - origenZ)) > 0.00001 &&
            tiempo - this.ultimoPaso >= this.cadenciaPasos) {
            if (window.CADUCOSonidos) window.CADUCOSonidos.reproducir('pasos');
            this.ultimoPaso = tiempo;
        }
    },

    remove: function () {
        this.el.removeEventListener('caduco-comenzar', this.alComenzar);
        try {
            this.bloqueado = false;
            this.actualizarRaycasterCursor();
        } catch (err) {}
        window.removeEventListener('keydown', this.alTeclaBajar);
        window.removeEventListener('keyup', this.alTeclaSubir);
        window.removeEventListener('blur', this.alPerderFoco);
        document.removeEventListener('visibilitychange', this.alVisibilidad);
        if (document.removeEventListener) {
            document.removeEventListener('pointerlockchange', this.alCambioBloqueo);
            document.removeEventListener('pointerlockerror', this.alErrorBloqueo);
            document.removeEventListener('caduco-visor-abierto', this.alVisorAbierto);
            document.removeEventListener('caduco-visor-cerrado', this.alVisorCerrado);
            document.removeEventListener('caduco-pausa-abierta', this.alPausaAbierta);
            document.removeEventListener('caduco-pausa-cerrada', this.alPausaCerrada);
        }
        this.controlesTactiles.forEach(function (item) {
            item.boton.removeEventListener('pointerdown', item.bajar);
            item.boton.removeEventListener('pointerup', item.subir);
            item.boton.removeEventListener('pointercancel', item.subir);
            item.boton.removeEventListener('lostpointercapture', item.subir);
        });
        if (this.canvas) {
            this.canvas.removeEventListener('pointerdown', this.alPunteroBajar);
            this.canvas.removeEventListener('pointermove', this.alPunteroMover);
            this.canvas.removeEventListener('pointerup', this.alPunteroSoltar);
            this.canvas.removeEventListener('pointercancel', this.alPunteroSoltar);
            this.canvas.removeEventListener('contextmenu', this.alContexto);
        }
    }
});
