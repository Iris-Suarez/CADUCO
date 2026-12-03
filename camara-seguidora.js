AFRAME.registerComponent('camara-seguidora', {
    schema: {
        retardo: { type: 'number', default: 450 },
        velocidad: { type: 'number', default: 1.8 }
    },

    init: function () {
        this.jugador = document.getElementById('camara-principal');
        this.cabezal = null;
        this.modelo = null;
        this.posicionJugador = new THREE.Vector3();
        this.historial = [];
        this.servoSonando = false;
        this.ultimoMovimiento = 0;
        this.objetivoAnterior = null;
        this.ultimoCambioObjetivo = 0;
        this.objetivoForzado = null;
        this.apagada = false;
        // Temporales reutilizados: evita GC durante la intro.
        this._tmpCabezal = new THREE.Vector3();
        this._tmpObjetivo = new THREE.Vector3();
        this._frame = 0;

        this.preparar = this.preparar.bind(this);

        this.el.addEventListener('model-loaded', this.preparar);

        if (this.el.getObject3D('mesh')) {
            this.preparar();
        }
    },

    preparar: function () {
        if (this.cabezal) return;

        var modelo = this.el.getObject3D('mesh');
        if (!modelo) return;

        // Piezas que forman el cabezal de la cámara.
        var nombres = ['Object_8', 'Object_10', 'Object_12', 'Object_14'];

        var piezas = nombres.map(function (nombre) {
            return modelo.getObjectByName(nombre);
        });

        if (piezas.some(function (pieza) { return !pieza; })) {
            console.warn('No se encontraron las piezas del cabezal.');
            return;
        }

        var cabezal = new THREE.Group();
        cabezal.name = 'CabezalMovilCamara';
        cabezal.position.set(3.22, -1.22, 0);
        cabezal.rotation.order = 'YZX';

        modelo.add(cabezal);
        modelo.updateMatrixWorld(true);

        piezas.forEach(function (pieza) {
            cabezal.attach(pieza);
        });

        this.modelo = modelo;
        this.cabezal = cabezal;

        // LED roja fija en el cabezal móvil.
        var led = new THREE.Mesh(
            new THREE.SphereGeometry(0.24, 16, 12),
            new THREE.MeshBasicMaterial({
                color: 0xFF2020,
                toneMapped: false
            })
        );

        led.position.set(-2.82, 2.12, 0.80);

        cabezal.add(led);
        this.led = led;

        var resplandor = new THREE.Mesh(
            new THREE.SphereGeometry(0.42, 16, 12),
            new THREE.MeshBasicMaterial({
                color: 0xFF3030,
                transparent: true,
                opacity: 0.22,
                depthWrite: false,
                toneMapped: false
            })
        );

        led.add(resplandor);
        this.resplandorLed = resplandor;
    },

    forzarObjetivo: function (vec) {
        this.objetivoForzado = vec.clone();
    },

    apagarCamara: function () {
        this.apagada = true;
    },

    tick: function (tiempo, delta) {
        if (!this.cabezal || !this.jugador) return;

        // Apagada (final): LED muerto, servo cortado, sin seguimiento.
        if (this.apagada) {
            if (this.led) this.led.visible = false;
            if (this.servoSonando && window.CADUCOSonidos) {
                window.CADUCOSonidos.detenerLoop('camaraServo');
            }
            this.servoSonando = false;
            return;
        }

        // En el menú la cámara está quieta y muda.
        if (!window.CADUCO_INICIADO) return;

        // En pausa se congela todo (el servo ya quedó muteado por el master).
        if (window.CADUCO_PAUSA) {
            if (this.servoSonando && window.CADUCOSonidos) {
                window.CADUCOSonidos.detenerLoop('camaraServo');
            }
            this.servoSonando = false;
            return;
        }

        if (this.led) {
            var encendida = (tiempo % 1600) < 1100;

            this.led.visible = encendida;
        }

        // Throttle: el seguimiento a 20 Hz alcanza (servo lento con
        // retardo de 450 ms). Corre 1 de cada 3 frames para no robarle
        // tiempo a la intro de la cama.
        this._frame++;
        var esSeguimiento = (this._frame % 3 === 0) || !!this.objetivoForzado;
        if (!esSeguimiento) return;
        var dtSeg = Math.min(Math.max(delta || 48, 0), 50) / 1000;

        // Posición del jugador en el mundo (ojos / cámara principal).
        // Se baja levemente para apuntar al cuerpo y no solo por encima.
        this.jugador.object3D.getWorldPosition(this.posicionJugador);
        this.posicionJugador.y -= 0.08;

        // Guardar historial para generar el retraso.
        this.historial.push({ t: tiempo, pos: this.posicionJugador.clone() });
        // Purgar muestras viejas (más de 2s).
        while (this.historial.length > 2 && tiempo - this.historial[0].t > 2000) {
            this.historial.shift();
        }

        // Buscar la posición de hace `retardo` ms.
        var retardo = (this.data && this.data.retardo) || 450;
        var objetivoRetrasado = this.historial[0].pos;
        for (var i = this.historial.length - 1; i >= 0; i--) {
            if (tiempo - this.historial[i].t >= retardo) {
                objetivoRetrasado = this.historial[i].pos;
                break;
            }
        }

        // Objetivo forzado (final): la cámara se auto-apunta ahí.
        if (this.objetivoForzado) objetivoRetrasado = this.objetivoForzado;

        // Rastrear si el objetivo realmente se desplaza.
        // Rotar la vista en el lugar no mueve la posición: no debe sonar.
        if (!this.objetivoAnterior) {
            this.objetivoAnterior = objetivoRetrasado.clone();
            this.ultimoCambioObjetivo = tiempo;
        } else if (this.objetivoAnterior.distanceTo(objetivoRetrasado) > 0.005) {
            this.objetivoAnterior.copy(objetivoRetrasado);
            this.ultimoCambioObjetivo = tiempo;
        }

        this.modelo.updateMatrixWorld();

        // Posición del cabezal en el mundo: sirve para no perder el
        // objetivo cuando el jugador está muy cerca o debajo.
        var posCabezalMundo = this.cabezal.getWorldPosition(this._tmpCabezal);

        var distancia = posCabezalMundo.distanceTo(objetivoRetrasado);
        // Si está pegado, no forzar el giro para evitar tembleque.
        if (distancia < 0.15) return;

        var objetivo = this.modelo.worldToLocal(
            this._tmpObjetivo.copy(objetivoRetrasado)
        );

        var diferencia = objetivo.sub(this.cabezal.position);

        var yaw = Math.atan2(diferencia.z, -diferencia.x);

        var pitch = -Math.atan2(
            diferencia.y,
            Math.hypot(diferencia.x, diferencia.z)
        );

        // Límites amplios para que SIEMPRE apunte al jugador.
        // Antes era ±45° / ±18° y lo perdía al caminar a los lados.
        yaw = THREE.MathUtils.clamp(
            yaw,
            -Math.PI * 0.85,
            Math.PI * 0.85
        );

        pitch = THREE.MathUtils.clamp(
            pitch,
            -Math.PI / 3,
            Math.PI / 3
        );

        // Seguimiento con retraso: giro lento tipo servo.
        var velocidad = (this.data && this.data.velocidad) || 1.8;
        var factor = 1 - Math.exp(-velocidad * dtSeg);

        // Interpolación por ángulo más corto: evita el salto al cruzar ±PI.
        var dYaw = Math.atan2(
            Math.sin(yaw - this.cabezal.rotation.y),
            Math.cos(yaw - this.cabezal.rotation.y)
        );
        var dPitch = pitch - this.cabezal.rotation.z;
        this.cabezal.rotation.y += dYaw * factor;

        this.cabezal.rotation.z += dPitch * factor;

        // Servo real: suena solo si el jugador se desplaza de verdad.
        // Mirar alrededor sin caminar no mueve la posición: silencio.
        // Si el objetivo lleva quieto, se corta aunque el cabezal asiente.
        var velGiro = (Math.abs(dYaw) + Math.abs(dPitch)) * factor / dtSeg;
        // Con objetivo forzado el cabezal viaja igual: habilitar el servo.
        if (this.objetivoForzado && velGiro >= 0.12) {
            this.ultimoCambioObjetivo = tiempo;
        }
        var objetivoQuietoMs = tiempo - this.ultimoCambioObjetivo;
        if (velGiro >= 0.12 && objetivoQuietoMs < 800) {
            this.ultimoMovimiento = tiempo;
            if (!this.servoSonando && velGiro > 0.18) {
                if (window.CADUCOSonidos) window.CADUCOSonidos.iniciarLoop('camaraServo');
                this.servoSonando = true;
            }
        } else if (this.servoSonando &&
                   (tiempo - this.ultimoMovimiento > 100 || objetivoQuietoMs > 500)) {
            if (window.CADUCOSonidos) window.CADUCOSonidos.detenerLoop('camaraServo');
            this.servoSonando = false;
        }
    },

    remove: function () {
        if (this.servoSonando && window.CADUCOSonidos) window.CADUCOSonidos.detenerLoop('camaraServo');
        this.servoSonando = false;
        this.el.removeEventListener('model-loaded', this.preparar);
        this.el.removeEventListener('click', this.alClic);
    }
});

AFRAME.registerComponent('ciclo-mama-camara', {
    schema: {
        primera: { type: 'number', default: 60000 },
        minimo: { type: 'number', default: 25000 },
        maximo: { type: 'number', default: 55000 }
    },

    init: function () {
        var componente = this;
        this.temporizador = null;
        // Arranca con el COMENZAR del menú, no con la carga.
        this.alComenzar = function () {
            if (componente.temporizador) return;
            componente.programar(componente.data.primera);
        };
        this.escena = this.el.sceneEl;
        if (this.escena) this.escena.addEventListener('caduco-comenzar', this.alComenzar);
    },

    programar: function (demora) {
        var componente = this;
        this.limpiar();
        this.temporizador = window.setTimeout(function () {
            componente.temporizador = null;
            componente.hablar();
            componente.programar(
                componente.data.minimo +
                Math.random() * (componente.data.maximo - componente.data.minimo)
            );
        }, demora);
    },

    hablar: function () {
        var sonidos = window.CADUCOSonidos;
        if (!sonidos) return;
        var voz = sonidos.vozAleatoria ? sonidos.vozAleatoria() : 'mama01';
        // La voz sale de la cámara de seguridad (audio posicional 3D).
        var origen = document.getElementById('camara-seguridad');
        var pos = origen ? origen.object3D.getWorldPosition(new THREE.Vector3()) : null;
        if (pos && sonidos.reproducirPosicional) sonidos.reproducirPosicional(voz, pos);
        else sonidos.reproducir(voz);
    },

    limpiar: function () {
        if (this.temporizador) window.clearTimeout(this.temporizador);
        this.temporizador = null;
    },

    remove: function () {
        if (this.escena) this.escena.removeEventListener('caduco-comenzar', this.alComenzar);
        this.limpiar();
    }
});

AFRAME.registerComponent('mensaje-camara-seguridad', {
    init: function () {
        this.alClic = function (evento) {
            evento.stopPropagation();

            if (window.CADUCOUI) {
                window.CADUCOUI.mensaje(
                    'La cámara me sigue a todas partes... Mamá siempre me está vigilando.'
                );
            }
        };

        this.el.addEventListener('click', this.alClic);
    },

    remove: function () {
        this.el.removeEventListener('click', this.alClic);
    }
});
