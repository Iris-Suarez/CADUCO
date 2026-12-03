(function () {
    'use strict';

    function pensar(texto) {
        if (window.CADUCOUI && window.CADUCOUI.mensaje) {
            window.CADUCOUI.mensaje(texto);
        }
    }

    function admitirClic(componente, margen) {
        var ahora = Date.now();
        if (ahora - (componente.ultimoClic || 0) < (margen || 350)) return false;
        componente.ultimoClic = ahora;
        return true;
    }

    AFRAME.registerComponent('relato-cama', {
        init: function () {
            var componente = this;
            this.alClic = function (evento) {
                if (evento && evento.stopPropagation) evento.stopPropagation();
                if (!admitirClic(componente, 350)) return;
                pensar('Tengo que tender la cama antes de que mamá vuelva a revisar el cuarto.');
            };
            this.el.addEventListener('click', this.alClic);
        },
        remove: function () { this.el.removeEventListener('click', this.alClic); }
    });

    AFRAME.registerComponent('mover-silla-caduco', {
        init: function () {
            var componente = this;
            this.silla = document.getElementById('silla');
            this.abierta = false;
            this.ocupada = false;
            this.temporizador = null;
            this.alClic = function (evento) {
                if (evento && evento.stopPropagation) evento.stopPropagation();
                if (!admitirClic(componente, 400) || componente.ocupada) return;
                componente.mover();
            };
            // Una sola instancia en #silla escucha sus proxies hijos
            // (asiento y respaldo): estado compartido, sin doble toggle.
            this.blancos = [];
            if (this.el.classList && this.el.classList.contains('interactivo')) {
                this.blancos.push(this.el);
            }
            Array.prototype.forEach.call(
                this.el.querySelectorAll('.interactivo'),
                function (nodo) { componente.blancos.push(nodo); }
            );
            this.blancos.forEach(function (nodo) {
                nodo.addEventListener('click', componente.alClic);
            });
        },
        mover: function () {
            if (!this.silla) return;
            var destinoZ = this.abierta ? -4.90 : -4.30;
            // No mover la silla encima del jugador: quedaría atrapado dentro.
            var camara = document.getElementById('camara-principal');
            if (camara) {
                var pc = camara.object3D.position;
                if (Math.abs(pc.x - 1.28) < 0.28 + 0.14 && Math.abs(pc.z - destinoZ) < 0.29 + 0.14) {
                    pensar('Estoy en el camino de la silla. Mejor me corro primero.');
                    return;
                }
            }
            if (window.CADUCOSonidos) window.CADUCOSonidos.reproducir('silla');
            var desde = this.silla.getAttribute('position');
            this.ocupada = true;
            this.silla.removeAttribute('animation__mover_caduco');
            this.silla.setAttribute('animation__mover_caduco', {
                property: 'position',
                from: desde.x + ' ' + desde.y + ' ' + desde.z,
                to: '1.28 0.5 ' + destinoZ,
                dur: 900,
                easing: 'easeInOutSine'
            });
            this.abierta = !this.abierta;
            pensar(this.abierta ?
                'La silla se arrastra por el piso. Espero que mamá no haya escuchado...' :
                'Mejor dejar la silla en su lugar. No debo hacer ruido.');
            var componente = this;
            this.temporizador = window.setTimeout(function () {
                componente.ocupada = false;
                componente.temporizador = null;
            }, 930);
        },
        remove: function () {
            if (this.temporizador) window.clearTimeout(this.temporizador);
            var alClic = this.alClic;
            (this.blancos || []).forEach(function (nodo) {
                nodo.removeEventListener('click', alClic);
            });
            this.blancos = [];
        }
    });

    AFRAME.registerComponent('planta-grande', {
        schema: { factor: { type: 'number', default: 1.35 } },

        init: function () {
            var componente = this;
            this.agrandar = function () {
                var raiz = componente.el.getObject3D('mesh');
                if (!raiz) return;
                var follaje = raiz.getObjectByName('potted_plant_04_plant');
                if (follaje && !follaje.userData.agrandada && follaje.geometry) {
                    follaje.geometry.computeBoundingBox();
                    var baseY = follaje.geometry.boundingBox.min.y;
                    var s = componente.data.factor;
                    follaje.scale.setScalar(s);
                    follaje.position.y += (1 - s) * baseY;
                    follaje.userData.agrandada = true;
                }
                var maceta = raiz.getObjectByName('potted_plant_04_pot');
                if (maceta && !maceta.userData.pintada) {
                    maceta.material = maceta.material.clone();
                    maceta.material.map = null;
                    maceta.material.color.set(0x8F4A2D);
                    maceta.material.roughness = 0.95;
                    maceta.material.metalness = 0;
                    maceta.material.needsUpdate = true;
                    maceta.userData.pintada = true;
                }
            };
            this.el.addEventListener('model-loaded', this.agrandar);
            if (this.el.getObject3D('mesh')) this.agrandar();
        },

        remove: function () {
            this.el.removeEventListener('model-loaded', this.agrandar);
        }
    });

    AFRAME.registerComponent('recuerdo-planta-caduco', {
        init: function () {
            var componente = this;
            this.numero = 0;
            this.recuerdos = [
                'Mamá regaba esta planta todas las mañanas. Antes era diferente...',
                'Ahora la cuido yo. No quiero que se marchite como todo lo demás.',
                'Todavía crece junto a la ventana. Me recuerda que afuera sigue habiendo vida.'
            ];
            this.alClic = function (evento) {
                if (evento && evento.stopPropagation) evento.stopPropagation();
                if (!admitirClic(componente, 350)) return;
                pensar(componente.recuerdos[componente.numero]);
                componente.numero = (componente.numero + 1) % componente.recuerdos.length;
            };
            this.el.addEventListener('click', this.alClic);
        },
        remove: function () { this.el.removeEventListener('click', this.alClic); }
    });

    AFRAME.registerComponent('lampara-mesa-caduco', {
        init: function () {
            var componente = this;
            this.prendida = false;
            this.luz = document.getElementById('luz-lampara-mesa');
            this.brillo = document.getElementById('resplandor-lampara-mesa');
            this.alClic = function (evento) {
                if (evento && evento.stopPropagation) evento.stopPropagation();
                if (!admitirClic(componente, 380)) return;
                componente.alternar();
            };
            this.el.addEventListener('click', this.alClic);
            this.pintar();
        },
        alternar: function () {
            if (window.CADUCOSonidos) window.CADUCOSonidos.reproducir('interruptorMesa');
            this.prendida = !this.prendida;
            this.pintar();
            pensar(this.prendida ?
                'Enciendo la lámpara del escritorio.' :
                'Apago la lámpara del escritorio. Mejor no llamar la atención desde el pasillo.');
        },
        pintar: function () {
            if (this.luz) this.luz.setAttribute('light', 'intensity', this.prendida ? 0.82 : 0);
            if (this.brillo) {
                this.brillo.setAttribute('material', 'emissive', this.prendida ? '#FFE6B3' : '#000000');
                this.brillo.setAttribute('material', 'emissiveIntensity', this.prendida ? 1.05 : 0);
                this.brillo.setAttribute('material', 'color', this.prendida ? '#FFF2D2' : '#B8B1A0');
            }
        },
        remove: function () {
            this.el.removeEventListener('click', this.alClic);
        }
    });

    AFRAME.registerComponent('reloj-pared', {
        init: function () {
            var grupo = new THREE.Group();

            // Caja del reloj, al tono oscuro del cuarto.
            var caja = new THREE.Mesh(
                new THREE.CylinderGeometry(0.17, 0.17, 0.05, 32),
                new THREE.MeshStandardMaterial({ color: 0x2C3D52, roughness: 0.85, metalness: 0 })
            );
            caja.rotation.x = Math.PI / 2;
            grupo.add(caja);

            // Esfera clara para leer la hora en la penumbra.
            var esfera = new THREE.Mesh(
                new THREE.CircleGeometry(0.15, 32),
                new THREE.MeshStandardMaterial({ color: 0xEDE6D2, roughness: 0.9, metalness: 0 })
            );
            esfera.position.z = 0.026;
            grupo.add(esfera);

            // Marcas de las 12 horas.
            var geoMarca = new THREE.BoxGeometry(0.010, 0.028, 0.004);
            var matMarca = new THREE.MeshStandardMaterial({ color: 0x1A2330, roughness: 0.9 });
            for (var i = 0; i < 12; i++) {
                var marca = new THREE.Mesh(geoMarca, matMarca);
                var angulo = i * Math.PI / 6;
                marca.position.set(Math.sin(angulo) * 0.128, Math.cos(angulo) * 0.128, 0.027);
                marca.rotation.z = -angulo;
                grupo.add(marca);
            }

            function aguja(ancho, largo, color, z) {
                var pivote = new THREE.Group();
                var malla = new THREE.Mesh(
                    new THREE.BoxGeometry(ancho, largo, 0.003),
                    new THREE.MeshStandardMaterial({ color: color, roughness: 0.8 })
                );
                malla.position.y = largo / 2 - 0.012;
                pivote.add(malla);
                pivote.position.z = z;
                grupo.add(pivote);
                return pivote;
            }

            this.agujaHora = aguja(0.014, 0.075, 0x1A2330, 0.028);
            this.agujaMinuto = aguja(0.010, 0.115, 0x1A2330, 0.030);
            this.agujaSegundo = aguja(0.004, 0.125, 0xA93226, 0.032);

            // Clavito central.
            var clavo = new THREE.Mesh(
                new THREE.SphereGeometry(0.009, 12, 10),
                new THREE.MeshStandardMaterial({ color: 0x1A2330, roughness: 0.6 })
            );
            clavo.position.z = 0.033;
            grupo.add(clavo);

            this.el.setObject3D('mesh', grupo);
            this.ultimoSegundo = -1;
            this.muerto = false;
            this.actualizar();

            var componente = this;
            this.alClic = function (evento) {
                if (evento && evento.stopPropagation) evento.stopPropagation();
                var ahora = new Date();
                var hh = ('0' + ahora.getHours()).slice(-2);
                var mm = ('0' + ahora.getMinutes()).slice(-2);
                if (window.CADUCOUI) window.CADUCOUI.mensaje('Son las ' + hh + ':' + mm + '. Acá adentro el tiempo no pasa...');
            };
            this.el.addEventListener('click', this.alClic);
        },

        actualizar: function () {
            var ahora = new Date();
            var s = ahora.getSeconds();
            // Un tac por segundo, sincronizado con el segundero.
            // Suena también en el menú, en cuanto el audio está habilitado.
            if (s !== this.ultimoSegundo) {
                this.ultimoSegundo = s;
                if (window.CADUCOSonidos) window.CADUCOSonidos.reproducir('relojTac');
            }
            var m = ahora.getMinutes() + s / 60;
            var h = (ahora.getHours() % 12) + m / 60;
            this.agujaSegundo.rotation.z = -(s / 60) * Math.PI * 2;
            this.agujaMinuto.rotation.z = -(m / 60) * Math.PI * 2;
            this.agujaHora.rotation.z = -(h / 12) * Math.PI * 2;
        },

        tick: function () {
            // Muerto (final): agujas quietas y sin tac.
            if (this.muerto) return;
            // En pausa el reloj se congela (la hora real sigue al reanudar).
            if (window.CADUCO_PAUSA) return;
            this.actualizar();
        },

        remove: function () {
            this.el.removeEventListener('click', this.alClic);
            this.el.removeObject3D('mesh');
        }
    });
})();
