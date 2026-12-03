AFRAME.registerComponent('interruptor-luz-caduco', {
    init: function () {
        var componente = this;
        this.encendida = true;
        this.temporizadores = [];
        this.alClic = function (event) {
            if (event.stopPropagation) event.stopPropagation();
            componente.alternar();
        };
        this.alFoco = function (event) {
            if (event.stopPropagation) event.stopPropagation();
            if (componente.encendida) {
                if (window.CADUCOSonidos) window.CADUCOSonidos.reproducir('interruptorTecho');
                componente.aplicar(true, true);
            } else if (window.CADUCOSonidos) {
                // Apagada: no enciende, pero suena el click del foco.
                window.CADUCOSonidos.reproducir('interruptorTecho');
            }
        };
        // El audio arranca bloqueado hasta el primer gesto: ahí se enciende
        // el zumbido si la luz está prendida.
        this.alPrimerGesto = function () {
            // Recién vale como "primer gesto" cuando el juego ya arrancó.
            if (!window.CADUCO_INICIADO) return;
            document.removeEventListener('pointerdown', componente.alPrimerGesto);
            document.removeEventListener('keydown', componente.alPrimerGesto);
            if (componente.encendida && window.CADUCOSonidos) {
                window.CADUCOSonidos.iniciarLoop('zumbido');
            }
        };
        this.iniciarControl = function () {
            componente.tecla = componente.el.querySelector('#tecla-interruptor');
            componente.area = componente.el.querySelector('#area-interruptor');
            componente.esferaIzq = document.getElementById('bombilla-izquierda');
            componente.focoTecho = document.getElementById('tocar-foco-techo');
            componente.esferaDer = document.getElementById('bombilla-derecha');
            componente.ambiente = document.getElementById('luz-ambiente');
            componente.direccional = document.getElementById('luz-direccional');
            componente.ventana = document.getElementById('luz-ventana');
            componente.focoIzq = document.getElementById('luz-foco-izquierdo');
            componente.focoDer = document.getElementById('luz-foco-derecho');
            if (componente.area) componente.area.addEventListener('click', componente.alClic);
            if (componente.tecla) componente.tecla.addEventListener('click', componente.alClic);
            // Clic en el foco del techo: si está prendida, repite el parpadeo;
            // si está apagada, no hace nada (solo el interruptor la enciende).
            if (componente.esferaIzq) componente.esferaIzq.addEventListener('click', componente.alFoco);
            if (componente.focoTecho) componente.focoTecho.addEventListener('click', componente.alFoco);
            document.addEventListener('pointerdown', componente.alPrimerGesto);
            document.addEventListener('keydown', componente.alPrimerGesto);
            componente.aplicar(true, false);
        };
        this.escena = this.el.sceneEl;
        if (this.escena && !this.escena.hasLoaded) {
            this.escena.addEventListener('loaded', this.iniciarControl, { once: true });
        } else {
            this.iniciarControl();
        }
    },

    fijarLuz: function (entidad, intensidad) {
        if (!entidad) return;
        // Solo uniform: cambiar intensity NO recompila shaders.
        // NO usar visible=true/false acá: eso sí recompila todo el
        // programa y traba al prender/apagar.
        entidad.setAttribute('light', 'intensity', intensidad);
    },

    bombilla: function (entidad, prendida) {
        if (!entidad) return;
        entidad.setAttribute('material', 'emissive', prendida ? '#FFF1B9' : '#000000');
        entidad.setAttribute('material', 'emissiveIntensity', prendida ? 0.65 : 0);
        entidad.setAttribute('material', 'color', prendida ? '#FFF4D7' : '#B4B6B5');
    },

    limpiar: function () {
        this.temporizadores.forEach(function (id) { window.clearTimeout(id); });
        this.temporizadores = [];
    },

    fijarEstado: function (prendida, potencia) {
        var f = prendida ? (potencia === undefined ? 1 : potencia) : 0;
        this.fijarLuz(this.ambiente, prendida ? 0.63 : 0);
        this.fijarLuz(this.direccional, prendida ? 0.23 : 0);
        this.fijarLuz(this.ventana, prendida ? 0.22 : 0.27);
        this.fijarLuz(this.focoIzq, 1.9 * f);
        if (this.focoDer) this.fijarLuz(this.focoDer, 1.08 * f);
        this.bombilla(this.esferaIzq, f > 0.12);
        if (this.esferaDer) this.bombilla(this.esferaDer, f > 0.12);
        if (this.tecla) this.tecla.setAttribute('position', prendida ? '-0.012 0.018 0' : '-0.012 -0.018 0');
        document.body.setAttribute('data-luz-habitacion', prendida ? 'on' : 'off');
        if (window.CADUCOSonidos) {
            if (prendida) window.CADUCOSonidos.iniciarLoop('zumbido');
            else window.CADUCOSonidos.detenerLoop('zumbido');
        }
    },

    aplicar: function (prendida, titileo) {
        var componente = this;
        this.limpiar();
        if (!titileo || !prendida) {
            this.fijarEstado(prendida);
            return;
        }
        [0.08, 0, 0.48, 0.13, 1].forEach(function (potencia, i) {
            var id = window.setTimeout(function () { componente.fijarEstado(true, potencia); }, i * 100);
            componente.temporizadores.push(id);
        });
    },

        alternar: function () {
            if (window.CADUCOSonidos) window.CADUCOSonidos.reproducir('interruptorPared');
            this.encendida = !this.encendida;
            this.aplicar(this.encendida, true);
            this.el.sceneEl.emit('energia-habitacion', { encendida: this.encendida }, false);
        },

    remove: function () {
        this.limpiar();
        if (this.escena) this.escena.removeEventListener('loaded', this.iniciarControl);
        if (this.area) this.area.removeEventListener('click', this.alClic);
        if (this.tecla) this.tecla.removeEventListener('click', this.alClic);
        if (this.esferaIzq) this.esferaIzq.removeEventListener('click', this.alFoco);
        if (this.focoTecho) this.focoTecho.removeEventListener('click', this.alFoco);
        document.removeEventListener('pointerdown', this.alPrimerGesto);
        document.removeEventListener('keydown', this.alPrimerGesto);
        if (window.CADUCOSonidos) window.CADUCOSonidos.detenerLoop('zumbido');
    }
});
