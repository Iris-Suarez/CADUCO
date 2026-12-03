AFRAME.registerComponent('ciclo-puerta-terror', {
    init: function () {
        var componente = this;
        // TEMPORAL: ciclo desactivado hasta nuevo aviso (puerta quieta y sin voces).
        // Para reactivarlo, poner CICLO_TERROR_ACTIVO en true.
        this.CICLO_TERROR_ACTIVO = false;
        this.temporizadores = [];
        this.ocupada = false;
        this.alClic = function (event) {
            if (event.stopPropagation) event.stopPropagation();
            if (window.CADUCOUI) window.CADUCOUI.mensaje('No puedo salir. Mamá puede estar del otro lado...');
        };
        this.alManija = function (event) {
            if (event.stopPropagation) event.stopPropagation();
            if (window.CADUCOSonidos) window.CADUCOSonidos.reproducir('manija');
            var pivote = document.getElementById('pivote-palanca');
            if (pivote) pivote.emit('manija-presionar');
            if (window.CADUCOUI) window.CADUCOUI.mensaje('Está cerrada con llave...');
        };
        this.iniciarControl = function () {
            componente.puerta = componente.el.querySelector('#puerta-pivote');
            componente.hoja = componente.el.querySelector('#puerta-hoja');
            componente.manijas = componente.el.querySelectorAll('.manija-puerta');
            if (componente.hoja) componente.hoja.addEventListener('click', componente.alClic);
            Array.prototype.forEach.call(componente.manijas, function (m) {
                m.addEventListener('click', componente.alManija);
            });
            if (componente.CICLO_TERROR_ACTIVO) {
                componente.programar(function () { componente.ciclo(); }, 12000);
            }
        };
        this.escena = this.el.sceneEl;
        if (this.escena && !this.escena.hasLoaded) {
            this.escena.addEventListener('loaded', this.iniciarControl, { once: true });
        } else {
            this.iniciarControl();
        }
    },
    programar: function (accion, demora) {
        var componente = this;
        var id = window.setTimeout(function () {
            componente.temporizadores = componente.temporizadores.filter(function (v) { return v !== id; });
            accion();
        }, demora);
        this.temporizadores.push(id);
    },
    ciclo: function () {
        if (!this.CICLO_TERROR_ACTIVO || this.ocupada || !this.puerta) return;
        var componente = this;
        this.ocupada = true;
        this.puerta.emit('puerta-abrir');
        var sonidos = window.CADUCOSonidos;
        if (sonidos) sonidos.reproducir('puertaAbrir');

        this.programar(function () {
            var voz = sonidos ? sonidos.vozAleatoria() : 'mama01';
            var duracionVoz = sonidos ? sonidos.duracion(voz) : 2154;
            // La voz sale de la cámara de seguridad (audio posicional 3D).
            var origen = document.getElementById('camara-seguridad');
            var pos = origen ? origen.object3D.getWorldPosition(new THREE.Vector3()) : null;
            if (sonidos) {
                if (pos && sonidos.reproducirPosicional) sonidos.reproducirPosicional(voz, pos);
                else sonidos.reproducir(voz);
            }

            componente.programar(function () {
                componente.puerta.emit('puerta-cerrar');
                if (sonidos) sonidos.reproducir('puertaCerrar');
                componente.programar(function () {
                    componente.ocupada = false;
                    componente.programar(function () { componente.ciclo(); }, 17000 + Math.random() * 10000);
                }, 820);
            }, duracionVoz + 150);
        }, 1900);
    },
    remove: function () {
        this.temporizadores.forEach(function (id) { window.clearTimeout(id); });
        this.temporizadores = [];
        if (this.escena) this.escena.removeEventListener('loaded', this.iniciarControl);
        if (this.hoja) this.hoja.removeEventListener('click', this.alClic);
        var alManija = this.alManija;
        Array.prototype.forEach.call(this.manijas || [], function (m) {
            m.removeEventListener('click', alManija);
        });
    }
});

AFRAME.registerComponent('figura-final', {
    init: function () {
        var negro = new THREE.MeshStandardMaterial({ color: 0x05070C, roughness: 1, metalness: 0 });
        var grupo = new THREE.Group();

        // Vestido largo.
        var vestido = new THREE.Mesh(new THREE.ConeGeometry(0.30, 1.25, 12), negro);
        vestido.position.y = 0.62;
        grupo.add(vestido);
        // Torso.
        var torso = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.18, 0.55, 10), negro);
        torso.position.y = 1.45;
        grupo.add(torso);
        // Brazos caídos, apenas hacia adelante.
        var geoBrazo = new THREE.CylinderGeometry(0.035, 0.028, 0.72, 8);
        var brazoIzq = new THREE.Mesh(geoBrazo, negro);
        brazoIzq.position.set(-0.20, 1.25, 0.04);
        brazoIzq.rotation.z = 0.08;
        grupo.add(brazoIzq);
        var brazoDer = new THREE.Mesh(geoBrazo, negro);
        brazoDer.position.set(0.20, 1.25, 0.04);
        brazoDer.rotation.z = -0.08;
        grupo.add(brazoDer);
        // Cabeza.
        var cabeza = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12), negro);
        cabeza.position.y = 1.88;
        grupo.add(cabeza);
        // Cabello largo hasta la cintura.
        var pelo = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.85, 10), negro);
        pelo.position.set(0, 1.55, -0.10);
        pelo.rotation.x = 0.12;
        grupo.add(pelo);
        // Ojos rojos tenues.
        var matOjo = new THREE.MeshBasicMaterial({ color: 0xAA1010, toneMapped: false });
        var ojoIzq = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), matOjo);
        ojoIzq.position.set(-0.05, 1.90, 0.115);
        grupo.add(ojoIzq);
        var ojoDer = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), matOjo);
        ojoDer.position.set(0.05, 1.90, 0.115);
        grupo.add(ojoDer);
        // Resplandor frío detrás para recortar la silueta.
        var halo = new THREE.PointLight(0x5A6E9E, 0.9, 4, 1);
        halo.position.set(0.4, 1.6, -0.3);
        grupo.add(halo);

        this.el.setObject3D('mesh', grupo);
    },

    mostrar: function () {
        this.el.setAttribute('visible', true);
    },

    remove: function () {
        this.el.removeObject3D('mesh');
    }
});

AFRAME.registerComponent('final-caduco', {
    init: function () {
        var componente = this;
        // El conteo arranca con el COMENZAR del menú, no con la carga.
        this.alComenzar = function () {
            if (componente.t1) return;
            componente.programarEn('t1', function () { componente.fasePuerta(); }, 180000);
        };
        this.el.addEventListener('caduco-comenzar', this.alComenzar);
        this.t1 = null;
        this.t2 = null;
        this.t3 = null;
        this.t4 = null;
        this.t5 = null;
        this.t6 = null;
        this.t7 = null;
        this.t8 = null;
    },

    fasePuerta: function () {
        // 1) Asegurar que el ciclo de mamá no esté en proceso: se frena
        // y se espera a que termine cualquier voz en curso.
        var mama = document.getElementById('camara-seguridad');
        var cm = mama && mama.components ? mama.components['ciclo-mama-camara'] : null;
        if (cm && cm.limpiar) cm.limpiar();

        var componente = this;
        componente.programarEn('t2', function () { componente.faseEncuadre(); }, 3500);
    },

    programarEn: function (slot, fn, demora) {
        this.limpiarSlot(slot);
        var componente = this;
        this[slot] = window.setTimeout(function () {
            componente[slot] = null;
            fn();
        }, demora);
        this[slot + 'Fin'] = Date.now() + demora;
        this[slot + 'Fn'] = fn;
    },

    limpiarSlot: function (slot) {
        if (this[slot]) window.clearTimeout(this[slot]);
        this[slot] = null;
    },

    pausarFinal: function () {
        var ahora = Date.now();
        for (var i = 1; i <= 8; i++) {
            var s = 't' + i;
            if (this[s]) {
                this[s + 'Resto'] = Math.max(0, (this[s + 'Fin'] || ahora) - ahora);
                window.clearTimeout(this[s]);
                this[s] = null;
            }
        }
    },

    reanudarFinal: function () {
        var componente = this;
        for (var i = 1; i <= 8; i++) {
            (function (s) {
                if (componente[s + 'Resto'] != null && componente[s + 'Fn']) {
                    var resto = componente[s + 'Resto'];
                    var fn = componente[s + 'Fn'];
                    componente[s + 'Resto'] = null;
                    componente.programarEn(s, fn, resto);
                }
            })('t' + i);
        }
    },

    faseEncuadre: function () {
        // 2) La ventana se cierra acá, justo cuando la cámara se mueve sola.
        window.CADUCO_FINAL_ACTIVO = true;
        if (window.CADUCOUI && window.CADUCOUI.cerrarFicha) window.CADUCOUI.cerrarFicha();
        var aviso = document.getElementById('mensaje-caduco');
        if (aviso) aviso.classList.remove('activo');
        // La cámara del jugador se auto-apunta a la puerta y se bloquea.
        window.CADUCO_BLOQUEO = true;
        // Velo transparente que traga todos los clics de la escena.
        var bloqueador = document.createElement('div');
        bloqueador.id = 'bloqueo-final-caduco';
        bloqueador.style.cssText = 'position:fixed;inset:0;background:transparent;z-index:20;pointer-events:auto;';
        document.body.appendChild(bloqueador);
        var hoja = document.getElementById('puerta-hoja');
        var escena = this.el.sceneEl;
        var pov = escena && escena.components ? escena.components['pov-caduco'] : null;
        if (pov && pov.apuntarA && hoja) {
            var p = new THREE.Vector3();
            hoja.object3D.getWorldPosition(p);
            p.y = Math.max(p.y, 1.15);
            pov.apuntarA(p, 2000);
        }

        var componente = this;
        componente.programarEn('t3', function () { componente.faseApertura(); }, 2300);
    },

    faseApertura: function () {
        // 3) Apertura parcial, como en el ciclo de terror.
        var pivote = document.getElementById('puerta-pivote');
        if (pivote) pivote.emit('puerta-abrir');
        if (window.CADUCOSonidos) window.CADUCOSonidos.reproducir('puertaAbrir');

        var componente = this;
        componente.programarEn('t4', function () { componente.faseApagon(); }, 1000);
    },

    faseApagon: function () {
        // 3) Se apaga todo lo que estaba prendido (y el visor, por si acaso).
        if (window.CADUCOUI && window.CADUCOUI.cerrarFicha) window.CADUCOUI.cerrarFicha();
        var inter = document.getElementById('interruptor-luz');
        var ci = inter && inter.components ? inter.components['interruptor-luz-caduco'] : null;
        if (ci) {
            ci.encendida = false;
            ci.aplicar(false, false);
        }
        var lampara = document.getElementById('lampara');
        var cl = lampara && lampara.components ? lampara.components['lampara-mesa-caduco'] : null;
        if (cl && cl.prendida) {
            cl.prendida = false;
            cl.pintar();
        }
        var pantalla = document.getElementById('pantalla-computadora');
        var pc = pantalla && pantalla.components ? pantalla.components['pantalla-interactiva'] : null;
        if (pc && pc.estado !== 'apagada' && pc.estado !== 'apagando') pc.cambiarEstado();
        var reloj = document.getElementById('reloj-pared');
        var cr = reloj && reloj.components ? reloj.components['reloj-pared'] : null;
        if (cr) cr.muerto = true;
        var cam = document.getElementById('camara-seguridad-modelo');
        var comp = cam && cam.components ? cam.components['camara-seguidora'] : null;
        if (comp && comp.apagarCamara) comp.apagarCamara();

        var componente = this;
        componente.programarEn('t5', function () { componente.faseVozFinal(); }, 1000);
    },

    faseVozFinal: function () {
        // 4) Último mama_03 y al terminar, FIN con silencio total.
        var sonidos = window.CADUCOSonidos;
        var duracion = 3600;
        if (sonidos) {
            duracion = (sonidos.duracion('mama03') || 3193) + 400;
            var hoja = document.getElementById('puerta-hoja');
            var pos = hoja ? hoja.object3D.getWorldPosition(new THREE.Vector3()) : null;
            if (pos && sonidos.reproducirPosicional) sonidos.reproducirPosicional('mama03', pos);
            else sonidos.reproducir('mama03');
        }
        var componente = this;
        componente.programarEn('t6', function () { componente.faseFigura(); }, duracion);
    },

    faseFigura: function () {
        // 5) La puerta se abre del todo y aparece la figura alta.
        var pivote = document.getElementById('puerta-pivote');
        if (pivote) pivote.emit('abrir-total');
        var figura = document.getElementById('figura-final');
        var cf = figura && figura.components ? figura.components['figura-final'] : null;
        if (cf) cf.mostrar();
        if (window.CADUCOSonidos) window.CADUCOSonidos.reproducir('puertaRechinido');

        // La cámara del jugador sube a la cabeza de la figura.
        var escena = this.el.sceneEl;
        var pov = escena && escena.components ? escena.components['pov-caduco'] : null;
        if (pov && pov.apuntarA) {
            var cabeza = new THREE.Vector3(2.52, 1.92, -3.78);
            var fig = document.getElementById('figura-final');
            if (fig) {
                fig.object3D.getWorldPosition(cabeza);
                cabeza.y += 1.88;
            }
            pov.apuntarA(cabeza, 1500);
        }

        var componente = this;
        componente.programarEn('t8', function () { componente.faseFin(); }, 4000);
    },

    faseFin: function () {
        // 4) Al terminar el mama_03: fundido a negro con FIN al mismo tiempo.
        window.CADUCO_FIN = true;
        if (window.CADUCOSonidos) {
            window.CADUCOSonidos.detenerLoop('viento');
            window.CADUCOSonidos.detenerLoop('zumbido');
            window.CADUCOSonidos.detenerLoop('pcHum');
        }
        // Velo negro y panel FIN juntos, al mismo tiempo.
        var velo = document.createElement('div');
        velo.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;transition:opacity 2.5s;z-index:60;pointer-events:auto;';
        document.body.appendChild(velo);
        window.requestAnimationFrame(function () { velo.style.opacity = '1'; });
        var panel = document.createElement('div');
        panel.style.cssText = 'position:fixed;inset:0;display:flex;flex-direction:column;gap:22px;align-items:center;justify-content:center;background:transparent;z-index:61;pointer-events:auto;';
        var texto = document.createElement('div');
        texto.textContent = 'FIN';
        texto.style.cssText = 'color:#e8ebf1;font:28px "Courier New",monospace;letter-spacing:8px;';
        panel.appendChild(texto);
        document.body.appendChild(panel);
        // Sin botón: a los 5s vuelve solo al menú principal.
        var componente = this;
        componente.programarEn('t7', function () { window.location.reload(); }, 5000);
    },

    remove: function () {
        this.el.removeEventListener('caduco-comenzar', this.alComenzar);
        var tiempos = [this.t1, this.t2, this.t3, this.t4, this.t5, this.t6, this.t7, this.t8];
        tiempos.forEach(function (t) { if (t) window.clearTimeout(t); });
        window.CADUCO_FINAL_ACTIVO = false;
    }
});
