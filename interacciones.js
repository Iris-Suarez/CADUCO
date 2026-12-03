(function () {
    'use strict';

    var fichas = {
        foto: {
            titulo: 'Fotografía familiar',
            descripcion: 'Mamá, mi hermana y yo. Antes de que me encerrara aquí. Antes de que el desapareciera. Cuesta recordar cuándo cambió todo...',
            imagen: 'assets/imagenes/foto_portarretrato.png',
            alt: 'Fotografía familiar'
        },
        jurassic: {
            titulo: 'Póster encontrado: Jurassic Park',
            descripcion: 'Un póster de Jurassic Park (1993). Es mi película favorita desde que mamá me regala una cada cumpleaños.',
            imagen: 'assets/imagenes/posters/jurassic_park_texturizado.png',
            alt: 'Póster de Jurassic Park'
        },
        leon: {
            titulo: 'Póster encontrado: Léon',
            descripcion: 'Un póster de Léon: El profesional (1994). Otro recuerdo de la habitación.',
            imagen: 'assets/imagenes/posters/leon_texturizado.png',
            alt: 'Póster de Léon'
        },
        nota: {
            titulo: 'Nota encontrada',
            descripcion: 'Reconozco mi letra. Debí esconder esta nota para que mamá no la encontrara.',
            texto: 'OTRA NOCHE ENCERRADO.\n\nMamá volvió a cerrar la puerta. Dice que es para protegerme, pero cada vez que se acerca me aterra.\n\nMi hermana sigue en el jardín. Puedo verla desde la ventana.\n\nMe pregunto que hay de malo en mi.'
        }
    };

    var temporizadorMensaje = null;
    var visorActivo = false;

    function mostrarMensaje(mensaje) {
        var elem = document.getElementById('mensaje-caduco');
        if (!elem) return;
        if (temporizadorMensaje !== null) window.clearTimeout(temporizadorMensaje);
        elem.textContent = mensaje;
        elem.classList.add('activo');
        temporizadorMensaje = window.setTimeout(function () {
            elem.classList.remove('activo');
            temporizadorMensaje = null;
        }, 5000);
    }

    function abrirFicha(tipo) {
        // Durante el final no se puede abrir el visor.
        if (window.CADUCO_FINAL_ACTIVO) return;
        // Al abrir el visor, los mensajes se cierran.
        var aviso = document.getElementById('mensaje-caduco');
        if (aviso) aviso.classList.remove('activo');
        var ficha = fichas[tipo];
        var overlay = document.getElementById('visor-foto-overlay');
        if (!ficha || !overlay) return;
        var titulo = document.getElementById('visor-foto-titulo');
        var pie = document.getElementById('visor-foto-pie');
        var foto = document.getElementById('visor-foto-imagen');
        var documento = document.getElementById('visor-foto-documento');
        if (titulo) titulo.textContent = ficha.titulo;
        if (pie) pie.textContent = ficha.descripcion;
        if (foto && documento) {
            if (ficha.imagen) {
                foto.src = ficha.imagen;
                foto.alt = ficha.alt || ficha.titulo;
                foto.style.display = 'block';
                documento.style.display = 'none';
                documento.textContent = '';
            } else {
                foto.style.display = 'none';
                documento.textContent = ficha.texto || '';
                documento.style.display = 'block';
            }
        }
        overlay.classList.add('activo');
        overlay.setAttribute('aria-hidden', 'false');
        if (!visorActivo && window.CADUCOSonidos) window.CADUCOSonidos.reproducir('interaccionAbrir');
        visorActivo = true;
        try { document.dispatchEvent(new CustomEvent('caduco-visor-abierto')); } catch (err) {}
        var boton = document.getElementById('visor-foto-cerrar');
        if (boton) boton.focus();
    }

    function cerrarFicha() {
        var overlay = document.getElementById('visor-foto-overlay');
        if (!overlay || !visorActivo) return;
        if (window.CADUCOSonidos) window.CADUCOSonidos.reproducir('interaccionCerrar');
        overlay.classList.remove('activo');
        overlay.setAttribute('aria-hidden', 'true');
        visorActivo = false;
        // Al cerrar la ventana se oculta el cursor (se re-bloquea en PC).
        // Va en el mismo gesto del click para que el navegador lo permita.
        try { document.dispatchEvent(new CustomEvent('caduco-visor-cerrado')); } catch (err) {}
    }

    window.CADUCOUI = {
        mensaje: mostrarMensaje,
        abrirFicha: abrirFicha,
        cerrarFicha: cerrarFicha,
        visorAbierto: function () { return visorActivo; }
    };

    function pausarJuego(pausar) {
        var escena = document.querySelector('a-scene');
        var fin = escena && escena.components ? escena.components['final-caduco'] : null;
        var mamaEl = document.getElementById('camara-seguridad');
        var cm = mamaEl && mamaEl.components ? mamaEl.components['ciclo-mama-camara'] : null;
        if (pausar) {
            if (fin && fin.pausarFinal) fin.pausarFinal();
            if (cm && cm.limpiar) cm.limpiar();
            if (window.CADUCOSonidos && window.CADUCOSonidos.pausarAudio) {
                window.CADUCOSonidos.pausarAudio(true);
            }
        } else {
            if (window.CADUCOSonidos && window.CADUCOSonidos.pausarAudio) {
                window.CADUCOSonidos.pausarAudio(false);
            }
            if (cm && cm.programar) {
                cm.programar(cm.data.minimo + Math.random() * (cm.data.maximo - cm.data.minimo));
            }
            if (fin && fin.reanudarFinal) fin.reanudarFinal();
        }
    }

    function alternarPausa(forzar) {
        var menu = document.getElementById('menu-pausa');
        if (!menu) return;
        var activar = typeof forzar === 'boolean' ? forzar : !window.CADUCO_PAUSA;
        window.CADUCO_PAUSA = activar;
        pausarJuego(activar);
        menu.classList.toggle('oculto', !activar);
        // Pausa abierta = mostrar cursor; al reanudar = ocultarlo (PC).
        try {
            document.dispatchEvent(new CustomEvent(activar ? 'caduco-pausa-abierta' : 'caduco-pausa-cerrada'));
        } catch (err) {}
    }

    document.addEventListener('DOMContentLoaded', function () {
        var cerrar = document.getElementById('visor-foto-cerrar');
        var overlay = document.getElementById('visor-foto-overlay');
        if (cerrar) cerrar.addEventListener('click', cerrarFicha);
        if (overlay) overlay.addEventListener('click', function (event) {
            if (event.target === overlay) cerrarFicha();
        });
        var reanudar = document.getElementById('btn-reanudar');
        var salir = document.getElementById('btn-salir');
        if (reanudar) reanudar.addEventListener('click', function () { alternarPausa(false); });
        if (salir) salir.addEventListener('click', function () { window.location.reload(); });
        document.addEventListener('keydown', function (event) {
            if (event.key !== 'Escape') return;
            if (visorActivo) { cerrarFicha(); return; }
            if (window.CADUCO_BLOQUEO || window.CADUCO_FIN || window.CADUCO_FINAL_ACTIVO) return;
            alternarPausa();
        });
    });
})();

AFRAME.registerComponent('examinar-caduco', {
    schema: { tipo: { type: 'string', default: 'foto' } },
    init: function () {
        var componente = this;
        this.alClic = function (event) {
            if (event.stopPropagation) event.stopPropagation();
            if (window.CADUCOUI) window.CADUCOUI.abrirFicha(componente.data.tipo);
        };
        this.el.addEventListener('click', this.alClic);
    },
    remove: function () { this.el.removeEventListener('click', this.alClic); }
});

AFRAME.registerComponent('hamaca-animada', {
    init: function () {
        var componente = this;
        this.ultimoTiempo = 0;
        this.anguloActual = 0;
        this.inicioImpulso = -Infinity;
        this.anguloInicialImpulso = 0;
        this.inicioSuave = -1;
        this.proximoSuave = 3600;
        this.ultimoClic = -Infinity;
        this.duracionSuave = 6200;
        this.escena = this.el.sceneEl;

        this.alClic = function (evento) {
            if (evento && evento.stopPropagation) evento.stopPropagation();
            componente.impulsar();
        };

        this.conectar = function () {
            componente.piernaIzquierda = componente.el.querySelector('#pierna_izquierda-pivote');
            componente.piernaDerecha = componente.el.querySelector('#pierna_derecha-pivote');
            // La imagen no es clicable (fondo transparente): solo la zona.
            componente.objetivo = null;
            componente.zonaTactil = componente.el.querySelector('#zona-toque-hamaca');
            if (componente.zonaTactil) componente.zonaTactil.addEventListener('click', componente.alClic);
        };

        if (this.escena && !this.escena.hasLoaded) {
            this.escena.addEventListener('loaded', this.conectar, { once: true });
        } else {
            this.conectar();
        }
    },

    impulsar: function () {
        if (this.ultimoTiempo - this.ultimoClic < 320) return;
        this.ultimoClic = this.ultimoTiempo;
        this.anguloInicialImpulso = this.anguloActual;
        this.inicioImpulso = this.ultimoTiempo;
        this.inicioSuave = -1;
        this.proximoSuave = this.ultimoTiempo + 11000;
    },

    tick: function (tiempo, delta) {
        // En pausa se congelan las fases sin perder el ritmo.
        var dt = typeof delta === 'number' ? delta : 0;
        if (window.CADUCO_PAUSA) {
            ['ultimoTiempo', 'inicioImpulso', 'inicioSuave', 'proximoSuave', 'ultimoClic'].forEach(function (k) {
                if (isFinite(this[k]) && this[k] > 0) this[k] += dt;
            }, this);
            return;
        }
        this.ultimoTiempo = tiempo;
        var radianes = Math.PI / 180;
        // Balanceo base: la nena siempre se amaca un poquito.
        var faseBase = tiempo * Math.PI * 2 / 5200;
        var angulo = 2.2 * Math.sin(faseBase);
        var piernaIzq = 3.0 * Math.sin(faseBase - 0.6);
        var piernaDer = 2.4 * Math.sin(faseBase - 0.6);
        var desdeImpulso = (tiempo - this.inicioImpulso) / 1000;

        if (desdeImpulso >= 0 && desdeImpulso < 8.3) {
            var fase = 2.65 * desdeImpulso;
            var amortiguacion = Math.exp(-0.36 * desdeImpulso);
            angulo += this.anguloInicialImpulso * Math.exp(-2.2 * desdeImpulso) -
                      22 * amortiguacion * Math.sin(fase);

            piernaIzq -= 30 * amortiguacion * (
                Math.sin(fase - 0.58) - Math.sin(-0.58) * Math.exp(-4 * desdeImpulso)
            );
            piernaDer -= 25 * amortiguacion * (
                Math.sin(fase - 0.82) - Math.sin(-0.82) * Math.exp(-4 * desdeImpulso)
            );
        } else {
            if (tiempo >= this.proximoSuave && this.inicioSuave < 0) {
                this.inicioSuave = tiempo;
                this.proximoSuave = tiempo + this.duracionSuave + 10500;
            }
            if (this.inicioSuave >= 0) {
                var avance = (tiempo - this.inicioSuave) / this.duracionSuave;
                if (avance >= 1) {
                    this.inicioSuave = -1;
                } else {
                    var envolvente = Math.pow(Math.sin(Math.PI * avance), 2);
                    var faseSuave = 2.50 * (tiempo - this.inicioSuave) / 1000;
                    angulo += 11 * envolvente * Math.sin(faseSuave);
                    piernaIzq += 18 * envolvente * Math.sin(faseSuave - 0.58);
                    piernaDer += 15 * envolvente * Math.sin(faseSuave - 0.82);
                }
            }
        }

        angulo = Math.max(-24, Math.min(24, angulo));
        piernaIzq = Math.max(-36, Math.min(36, piernaIzq));
        piernaDer = Math.max(-32, Math.min(32, piernaDer));
        this.anguloActual = angulo;
        this.el.object3D.rotation.z = angulo * radianes;
        if (this.piernaIzquierda) this.piernaIzquierda.object3D.rotation.z = piernaIzq * radianes;
        if (this.piernaDerecha) this.piernaDerecha.object3D.rotation.z = piernaDer * radianes;
    },

    remove: function () {
        if (this.escena) this.escena.removeEventListener('loaded', this.conectar);
        if (this.objetivo) this.objetivo.removeEventListener('click', this.alClic);
        if (this.zonaTactil) this.zonaTactil.removeEventListener('click', this.alClic);
    }
});

AFRAME.registerComponent('suelo-exterior', {
    init: function () {
        var componente = this;
        var cv = document.createElement('canvas');
        cv.width = 512;
        cv.height = 512;
        var ctx = cv.getContext('2d');
        var BH = 512 / 3;
        var paletas = [
            ['#A9A9A9', '#8C8C8C', '#787878'],
            ['#9A9A9A', '#7A7A7A', '#555555'],
            ['#C9A227', '#8F7A33', '#5E5226']
        ];
        for (var b = 0; b < 3; b++) {
            var grad = ctx.createLinearGradient(0, b * BH, 0, (b + 1) * BH);
            grad.addColorStop(0, paletas[b][0]);
            grad.addColorStop(0.5, paletas[b][1]);
            grad.addColorStop(1, paletas[b][2]);
            ctx.fillStyle = grad;
            ctx.fillRect(0, b * BH, 512, BH + 1);
        }
        ctx.fillStyle = 'rgba(0, 0, 0, 0.20)';
        for (var i = 0; i < 420; i++) {
            var w = 20 + Math.random() * 90;
            ctx.fillRect(Math.random() * 512, Math.random() * 512, w, 2 + Math.random() * 4);
        }
        ctx.fillStyle = 'rgba(210, 220, 205, 0.06)';
        for (var j = 0; j < 160; j++) {
            ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
        }
        var textura = new THREE.CanvasTexture(cv);
        if (THREE.SRGBColorSpace) textura.colorSpace = THREE.SRGBColorSpace;
        textura.wrapS = THREE.RepeatWrapping;
        textura.wrapT = THREE.RepeatWrapping;
        textura.repeat.set(3, 1);
        var aplicar = function () {
            var malla = componente.el.getObject3D('mesh');
            if (!malla) return;
            malla.geometry.dispose();
            malla.geometry = new THREE.CircleGeometry(6, 48, 0, Math.PI);
            malla.material.map = textura;
            malla.material.color.set('#FFFFFF');
            malla.material.needsUpdate = true;
        };
        this.el.addEventListener('loaded', aplicar);
        aplicar();
    },

    remove: function () {}
});

AFRAME.registerComponent('nubes-fondo', {
    init: function () {
        var el = this.el;
        var intentos = 0;
        var armar = function () {
            var malla = el.getObject3D('mesh');
            if (!malla) {
                if (intentos++ < 20) window.setTimeout(armar, 250);
                return;
            }
            var cv = document.createElement('canvas');
            cv.width = 1024;
            cv.height = 288;
            var ctx = cv.getContext('2d');
            var dibujarNube = function (cx, cy, w, h, alfa) {
                for (var i = 0; i < 26; i++) {
                    var t = Math.random();
                    var xx = cx + (Math.random() - 0.5) * w;
                    var yy = cy + (Math.random() - 0.5) * h * 0.55;
                    var r = (14 + Math.random() * 42) * (w / 420);
                    var g = ctx.createRadialGradient(xx, yy, 0, xx, yy, r);
                    g.addColorStop(0, 'rgba(232, 236, 240, ' + (alfa * (0.55 + Math.random() * 0.3)).toFixed(2) + ')');
                    g.addColorStop(1, 'rgba(232, 236, 240, 0)');
                    ctx.fillStyle = g;
                    ctx.beginPath();
                    ctx.arc(xx, yy, r, 0, Math.PI * 2);
                    ctx.fill();
                }
            };
            dibujarNube(150, 190, 420, 130, 0.85);
            dibujarNube(430, 150, 480, 150, 0.9);
            dibujarNube(730, 180, 430, 130, 0.8);
            dibujarNube(950, 140, 380, 120, 0.85);
            ctx.globalCompositeOperation = 'destination-in';
            var fundido = ctx.createLinearGradient(0, 0, 1024, 0);
            fundido.addColorStop(0, 'rgba(0, 0, 0, 0)');
            fundido.addColorStop(0.12, 'rgba(0, 0, 0, 1)');
            fundido.addColorStop(0.88, 'rgba(0, 0, 0, 1)');
            fundido.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = fundido;
            ctx.fillRect(0, 0, 1024, 288);
            var tex = new THREE.CanvasTexture(cv);
            if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = 4;
            malla.material.map = tex;
            malla.material.needsUpdate = true;
        };
        this.el.addEventListener('loaded', armar);
        armar();
    }
});

AFRAME.registerComponent('cajon-caduco', {
    schema: {
        documento: { type: 'boolean', default: false }
    },

    init: function () {
        var componente = this;
        var pos = this.el.getAttribute('position');

        this.x = pos.x;
        this.y = pos.y;
        this.z = pos.z;

        this.abierto = false;
        this.temporizador = null;

        this.alClic = function (event) {
            if (event.stopPropagation) event.stopPropagation();
            componente.alternar();
        };

        this.iniciarControl = function () {
            componente.frente = componente.el.querySelector('.interactivo');
            componente.nota = componente.el.querySelector('#nota-cajon');

            if (componente.frente) {
                componente.frente.addEventListener('click', componente.alClic);
            }

            if (componente.nota) {
                componente.nota.setAttribute('visible', false);
                componente.nota.classList.remove('interactivo');
                componente.refrescarRaycaster();
                componente.texturizarNota();
            }
        };

        this.escena = this.el.sceneEl;

        if (this.escena && !this.escena.hasLoaded) {
            this.escena.addEventListener('loaded', this.iniciarControl, { once: true });
        } else {
            this.iniciarControl();
        }
    },

    refrescarRaycaster: function () {
        if (this.escena && this.escena.components && this.escena.components.raycaster) {
            this.escena.components.raycaster.refreshObjects();
        }
    },

    texturizarNota: function () {
        if (!this.nota || this.notaTextureada) return;
        var malla = this.nota.getObject3D('mesh');
        if (!malla) {
            if (!this.reintentosNota) this.reintentosNota = 0;
            if (this.reintentosNota < 20) {
                this.reintentosNota++;
                var comp = this;
                window.setTimeout(function () { comp.texturizarNota(); }, 250);
            }
            return;
        }
        var cv = document.createElement('canvas');
        cv.width = 512;
        cv.height = 358;
        var ctx = cv.getContext('2d');
        ctx.fillStyle = '#E8E0C9';
        ctx.fillRect(0, 0, 512, 358);
        ctx.fillStyle = 'rgba(120, 90, 60, 0.13)';
        for (var i = 0; i < 220; i++) {
            ctx.fillRect(Math.random() * 512, Math.random() * 358, 2, 2);
        }
        ctx.strokeStyle = 'rgba(170, 60, 50, 0.55)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(56, 20);
        ctx.lineTo(56, 338);
        ctx.stroke();
        ctx.strokeStyle = '#2A3550';
        ctx.lineCap = 'round';
        var rnd = function (a, b) { return a + Math.random() * (b - a); };
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(86, 52);
        ctx.lineTo(300 + rnd(-20, 20), 50 + rnd(-3, 3));
        ctx.stroke();
        var y = 108;
        while (y < 330) {
            ctx.lineWidth = rnd(5, 7);
            var xFin = rnd(330, 470);
            ctx.beginPath();
            ctx.moveTo(86, y + rnd(-2, 2));
            ctx.bezierCurveTo(
                200, y + rnd(-4, 4),
                280, y + rnd(-4, 4),
                xFin, y + rnd(-3, 3)
            );
            ctx.stroke();
            y += rnd(30, 40);
        }
        var textura = new THREE.CanvasTexture(cv);
        if (THREE.SRGBColorSpace) textura.colorSpace = THREE.SRGBColorSpace;
        textura.anisotropy = 4;
        malla.material.map = textura;
        malla.material.color.set('#FFFFFF');
        malla.material.needsUpdate = true;
        this.notaTextureada = true;
    },

    alternar: function () {
        this.abierto = !this.abierto;

        if (window.CADUCOSonidos) {
            window.CADUCOSonidos.reproducir(this.abierto ? 'cajonAbrir' : 'cajonCerrar');
        }

        if (this.temporizador !== null) {
            window.clearTimeout(this.temporizador);
            this.temporizador = null;
        }

        var actual = this.el.getAttribute('position');
        var destinoZ = this.z + (this.abierto ? 0.19 : 0);

        this.el.removeAttribute('animation__abrir_cajon');
        this.el.setAttribute('animation__abrir_cajon', {
            property: 'position',
            from: actual.x + ' ' + actual.y + ' ' + actual.z,
            to: this.x + ' ' + this.y + ' ' + destinoZ,
            dur: 530,
            easing: 'easeInOutSine'
        });

        if (this.nota) {
            var nota = this.nota;
            var componente = this;
            if (!this.abierto) {
                this.temporizador = window.setTimeout(function () {
                    nota.setAttribute('visible', false);
                    nota.classList.remove('interactivo');
                    componente.refrescarRaycaster();
                }, 350);
            } else {
                this.temporizador = window.setTimeout(function () {
                    nota.setAttribute('visible', true);
                    nota.classList.add('interactivo');
                    componente.refrescarRaycaster();
                }, 220);
            }
        }

        if (this.abierto && !this.data.documento && window.CADUCOUI) {
            window.CADUCOUI.mensaje('El cajón está vacío.');
        }
    },

    remove: function () {
        if (this.temporizador !== null) {
            window.clearTimeout(this.temporizador);
        }

        if (this.escena) {
            this.escena.removeEventListener('loaded', this.iniciarControl);
        }

        if (this.frente) {
            this.frente.removeEventListener('click', this.alClic);
        }
    }
});
