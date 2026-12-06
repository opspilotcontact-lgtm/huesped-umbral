// El guion de la noche (pestaña «Guion» del doc del plan): cada frase con su código, quién la dice y por qué canal.
// Lo usan el estudio de grabación (estudio.html) y el director de la historia (js/f4/historia.js).
//
// quien: T Tomás de verdad · I imitación torpe del Largo · F imitación fina · U tu voz deformada · C otros canales
//        (R, N, K y A son frases de Tomás: se graban con su voz y suenan como T)
// var:   'hab' → la frase lleva [HABITACIÓN] y se graba una vez por habitación (HABITACIONES)
//        'hora' → T05 se graba en tres trozos: antes, la hora (HORAS) y después
//
// Lo que va entre paréntesis en el texto son acotaciones: no se dicen.

export const HABITACIONES = [
  ['dormitorio', 'el dormitorio'], ['bano', 'el baño'], ['cocina', 'la cocina'],
  ['salon', 'el salón'], ['pasillo', 'el pasillo'], ['otra', 'la otra habitación'],
];

// [HORA]: de las diez de la noche a las seis de la mañana, por cuartos
const NUM = ['doce', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once'];
export const HORAS = [];
for (const h of [22, 23, 0, 1, 2, 3, 4, 5, 6]) for (const m of [0, 15, 30, 45]) {
  const hh = (m === 45 ? h + 1 : h) % 12, art = hh === 1 ? 'la' : 'las', n = NUM[hh];
  const txt = m === 0 ? `${art} ${n} en punto` : m === 15 ? `${art} ${n} y cuarto` : m === 30 ? `${art} ${n} y media` : `${art} ${n} menos cuarto`;
  HORAS.push([`${String(h).padStart(2, '0')}${String(m).padStart(2, '0')}`, txt]);
}

const L = (codigo, quien, canal, cuando, texto, extra = {}) => ({ codigo, quien, canal, cuando, texto, ...extra });

export const GUION = [
  // ---- Fases 1 y 2 · Contacto y tiza ----
  L('T01', 'T', 7, 'En bucle cada 12 s hasta que contestes', 'Aquí Lechuza, canal siete. ¿Me recibe alguien? Cambio.'),
  L('T02', 'T', 7, 'Si en 60 s no contestas', 'Sé que hay alguien. Se te ha encendido la luz verde. Aprieta el botón del costado y habla. Cambio.'),
  L('T03', 'T', 7, 'Al contestar', '¡Recibido! Dios mío… recibido. No, no me digas tu nombre. Por radio no se dan nombres. Te voy a llamar Umbral. Di «aquí Umbral, cambio», y suelta el botón. Cambio.'),
  L('T04', 'T', 7, 'Si hablas antes de su «cambio»', 'Espera a que acabe, Umbral. Por radio se habla de uno en uno. Cuando oigas «cambio», te toca. Cambio.'),
  L('T05a', 'T', 7, 'Tras tu indicativo (1 de 3)', 'Fuerte y claro. Oye, ¿qué hora tienes ahí? (pausa) Yo tengo…'),
  L('T05h', 'T', 7, 'La hora (2 de 3), una toma por hora', '[HORA]', { var: 'hora' }),
  L('T05b', 'T', 7, 'Tras tu indicativo (3 de 3)', '(pausa larga) La misma. Aquí es catorce de noviembre del ochenta y seis. Y por cómo suenas, tú no estás en el ochenta y seis. Cambio.'),
  L('T06', 'T', 7, 'Sigue', 'No sé cómo me oyes y me da igual. Escúchame bien: esta noche algo va a intentar entrar en tu casa. Igual que entró en la mía. Cambio.'),
  L('T07', 'T', 7, 'Sigue', 'No me preguntes qué es. No hay tiempo. Mira encima de tu mesa. ¿Hay una tiza? Cambio.'),
  L('T08', 'T', 7, 'Al coger la tiza', 'Cógela. Ve a la puerta de esa habitación y pinta una raya en el marco, de arriba abajo. Por dentro. Cambio.'),
  L('T09', 'T', 7, 'Al marcar el primer umbral', 'Eso es. Así sabe que esa puerta tiene dueño. Ahora las ventanas. Y el espejo grande, si tienes. Todo lo que dé a otro sitio. Cambio.'),
  L('T10', 'T', 7, 'Al entrar en otra habitación', 'Te oigo distinto. ¿Te has movido? Bien. Marca también ahí. Todo por donde vayas a pasar esta noche. Cambio.'),
  L('T11', 'T', 7, 'Tras el pitido del fax', '¿Ha sonado algo? Lo he oído por la radio. Aquí, en la oficina, tengo el fax encendido. Si en tu casa hay un aparato beige con un auricular… no lo toques todavía. Cambio.'),
  L('T12', 'T', 7, 'Al acabar la tiza', 'Ya está. Umbral, ahora va a pasar una cosa y no quiero que te asustes. A mí me pasó a las tres menos cuarto. La luz. Cambio.'),
  L('T12b', 'T', 7, 'Si tardas más de 4 min en marcar', 'Umbral, no te entretengas. Las puertas y las ventanas. Las que veas. Cambio.'),
  // ---- Fases 3 y 4 · Apagón y cámara ----
  L('T13', 'T', 7, '5 s después del apagón', 'Umbral. ¿Sigues ahí? Al lado de la radio hay una linterna de manivela. Cógela y dale vueltas. Pero lejos de las puertas, que lo oye. Cambio.'),
  L('T14', 'T', 7, 'Si hablas mientras suenan los pasos', 'Calla. Calla. ¿Lo oyes tú también? No te muevas. (silencio) Cambio.'),
  L('T15', 'T', 7, 'Al volver al puesto', 'Bien. Ya estás. Te voy a mandar una cosa por el fax. El papel es más seguro que la radio. Ve a por él. Cambio.'),
  L('T16', 'T', 7, 'Al arrancar el fax', '¿Lo tienes? Esa máquina era de Pilar. Mi mujer. Búscala donde se guardan las cosas que no se usan. Cambio.'),
  L('T17', 'T', 7, 'Al encontrar la cámara', '¿La tienes? Tiene una foto dentro, ¿verdad? Siempre dejaba una a medio sacar. Tira de ella. ¿Qué se ve? (pausa) Nada raro, ¿no? Así salían todas. Cambio.'),
  L('T18', 'T', 7, 'Cuando la foto de Pilar termina de revelarse', 'Esa es mi cocina. En marzo. Ella me la enseñó y yo no vi nada. (pausa) Mírala tú. En la puerta. (se le quiebra la voz) Cambio.'),
  L('T19', 'T', 7, 'Sigue', 'Pilar decía que la película ve lo que el ojo no. Antes de entrar en un cuarto, mira por el visor. Si ves algo, hazle una foto, revélala, sécala y mándamela. Seca, que el fax se atasca. Tengo sus apuntes. Sabré qué hacer. Cambio.'),
  L('T20', 'T', 7, 'Primer asomo en una ventana', 'No lo mires mucho. Un poco, sí: eso lo para. Mucho, no. Cambio.'),
  // ---- Fase 5 · El rastro ----
  L('T21', 'T', 7, 'Al mandar la primera foto', 'Me está llegando. Despacio… Espérate junto al fax. Cambio.'),
  L('T22', 'T', 7, 'Si la foto sale vacía', 'Ahí no hay nada. Me has gastado una foto, Umbral. Quedan pocas. Cambio.'),
  L('T23', 'T', 7, 'Si la foto lo muestra dormido', 'Lo tienes en [HABITACIÓN]. Dormido. Mientras duerma no cruza. Pero no entres ahí sin mirar antes. Cambio.', { var: 'hab' }),
  L('T24', 'T', 7, 'Pista de la sal', 'Necesitas sal. Pilar la tenía donde el agua. En tu casa, busca donde esté el agua. Cambio.'),
  L('T25', 'T', 7, 'Al coger la sal', 'La sal no se tira: se pone. Una raya en el suelo, de un lado del marco al otro. Pero todavía no. Si sellas en mal orden, se queda dentro. Espera a mi papel. Cambio.'),
  L('T26', 'T', 7, 'Tras la primera imitación torpe', 'Umbral, ¿has oído eso? Eso no era yo. No le contestes. Nunca. Te mando algo. Cambio.'),
  L('T27', 'T', 9, 'En el canal 9, la primera vez', 'Aquí estoy. En el nueve. Soy yo. Acércate la radio. ¿Oyes el reloj? Ese es el de la oficina. Vuelve al siete cuando quieras. Cambio.'),
  L('T28', 'T', 7, 'Si gastas el flash sin motivo', 'Cada vez que dispara, sabe dónde estás. Pilar lo aprendió tarde. Cambio.'),
  L('T29', 'T', 7, 'Si mandas fax con él cerca', '¡Apártate del fax! Está al lado tuyo. Cambio.'),
  L('I01', 'I', 7, 'Imitación torpe', 'Aquí… Lechuza. Umbral. ¿Me recibes? ¿Me recibes? ¿Me recibes?', { monta: ['T01', 'T03', 'T01', 'T01', 'T01'] }),
  L('I02', 'I', 7, 'Imitación torpe', 'Umbral, ven. Ven a la ventana.', { monta: ['T03', 'T09', 'T09'] }),
  L('I03', 'I', 7, 'Imitación torpe', '¿Dónde estás, Umbral? Dime dónde.', { monta: ['T10', 'T03', 'T07'] }),
  L('I04', 'I', 7, 'Imitación torpe', 'Mira encima de tu mesa. Mira encima. De tu mesa.', { monta: ['T07', 'T07', 'T07'] }),
  L('I05', 'I', 7, 'Imitación torpe', 'Te voy a llamar Umbral. (con la misma entonación de T03, pero lenta)', { monta: ['T03'], lenta: true }),
  L('C01', 'C', 19, 'Canal 19', 'A ver, compañeros, que voy cargado hasta arriba, y en [HABITACIÓN] me han dejado una caja de carretes. Qué cosas, ¿eh? Cambio y corto.', { var: 'hab' }),
  L('C02', 'C', 9, 'Canal 9, la central', 'Central a todas las unidades: aviso en la calle de la Harinera, vecino oye ruidos en ventana de cocina. Unidad más cercana. (estática)'),
  L('C03', 'C', 13, 'Canal 13', '(solo respiración, cerca del micrófono)'),
  L('C04', 'C', 19, 'Canal 19, en cualquier momento', '…y ya le dije al de la harinera de Peñarroya, el del teléfono que empieza por cincuenta y seis, que esta semana no paso. Cambio y corto.'),
  // ---- Las mecánicas, dichas por radio ----
  L('R01', 'T', 7, 'Tras T17', 'Pilar las revelaba otra vez. En el lavabo, en una cubeta, con agua y un puñado de sal. Decía que la sal lo fija. Ve donde pintaste la cruz. Cambio.'),
  L('R02', 'T', 7, 'Al llegar a la cubeta', 'Abre el grifo. Hasta la mitad. Ahora la sal: un puñado, no más, que la vas a necesitar. Cambio.'),
  L('R03', 'T', 7, 'Al llenar', 'Métela y mece la cubeta. Despacio, como quien mece una cuna. Y no levantes la vista: encima tienes el espejo. Cambio.'),
  L('R04', 'T', 7, 'Si meces a lo bruto', 'Despacio, Umbral. Si la mueves así, se emborrona. Cambio.'),
  L('R05', 'T', 7, 'La primera vez que sacas una foto mojada', 'Sacúdela, o cuélgala en la cuerda del pasillo. Sacudir es rápido, pero suena. Cambio.'),
  L('R06', 'T', 7, 'Si revelas sin sal', 'Esa no te va a enseñar nada. Sin sal no sale. Cambio.'),
  L('N01', 'T', 7, 'La primera vez ante el fax', 'El número de la oficina está en mi tarjeta. No te lo digo por radio: nos escucha. Búscalo en mis papeles. Cambio.'),
  L('N03', 'T', 7, 'Al conectar la primera vez', '¡Me está sonando el fax! Eres tú. Mete la foto. Cambio.'),
  L('K01', 'T', 7, 'Primer contraste', 'Ahora escúchame: cuando no se pueda hablar, se contesta con el botón. Un clic es sí. Dos, no. Tres, que repita. Pruébalo: ¿me oyes? (esperas un clic) Bien. Cambio.'),
  L('K02', 'T', 7, 'Contraste', 'Mira tu foto de cerca. ¿Tiene los ojos abiertos? Un clic sí, dos no. Cambio.'),
  L('K03', 'T', 7, 'Contraste', '¿Cuántos dedos tiene en el marco? Un clic por dedo. Cambio.'),
  L('K04', 'T', 7, 'Contraste', '¿La mano está a la izquierda del marco? Un clic sí, dos no. Cambio.'),
  L('K05', 'T', 7, 'Predicción', 'En las de Pilar, cuando hacía eso, luego iba a [HABITACIÓN]. Prepara sal ahí. Cambio.', { var: 'hab' }),
  L('K06', 'T', 7, 'Si tus clics no cuadran con la foto', 'No cuadra con lo que me dices. Mírala otra vez. Cambio.'),
  L('K07', 'T', 7, 'Si tardas en contestar', 'Umbral, un clic o dos. No tengo toda la noche. Cambio.'),
  L('T50', 'T', 7, 'Tras el tercer envío', 'Se te ha acabado el papel, me llega cortado. Pilar compraba los rollos de dos en dos. Busca la caja. Cambio.'),
  L('T51', 'T', 7, 'Si pones el rollo al revés', 'Me llega en blanco, Umbral. El papel brillante, hacia fuera. Cambio.'),
  L('T52', 'T', 7, 'Minuto 17, con estática creciente', 'Umbral… te pierdo… las pilas… de petaca… en un cajón… (se apaga)', { sinCambio: true }),
  L('F00', 'F', 7, 'Al encender con las pilas nuevas', 'Umbral. Ya está. ¿Me recibes?', { monta: ['T03', 'T01'] }),
  L('T53', 'T', 7, '20 s después, en el 7', '¿Me oyes ahora, Umbral? Lo de antes no era yo. Acércate la radio y escucha el reloj. Cambio.'),
  L('T54', 'T', 7, 'La primera vez que el bote baja de la mitad', 'Cuidado con la sal. La misma sirve para revelar y para cerrar. Si la gastas toda en fotos, luego no tendrás con qué. Cambio.'),
  L('F08', 'F', 7, 'Cuando el Largo está al otro lado de tu puerta', 'Respira, Umbral. Respira hondo, que te oigo nervioso. Cambio.'),
  L('F09', 'F', 7, 'Voz falsa', '¿Estás en [HABITACIÓN]? Un clic sí. Cambio.', { var: 'hab' }),
  L('F10', 'F', 7, 'Voz falsa', '¿Estás solo? Un clic sí, dos no. Cambio.'),
  L('F11', 'F', 7, 'Voz falsa', 'No hace falta que la reveles. Mándamela así. Cambio.'),
  // ---- Fases 6 y 7 · La caída y el cierre ----
  L('T30', 'T', 7, 'Minuto 20', 'Umbral… aquí ha cambiado algo. La puerta del almacén está… (golpe) ¡No! ¡NO! Pilar, no… (corte en seco)', { sinCambio: true }),
  L('F01', 'F', 7, 'Al acabar la estática', 'Umbral. Ya pasó. Ya se ha ido. ¿Me recibes? Cambio.'),
  L('F02', 'F', 7, '30 s después', 'Necesito que te asomes a la ventana de [HABITACIÓN]. Dime si lo ves. Cambio.', { var: 'hab' }),
  L('F03', 'F', 7, 'Si no contestas', '¿En qué habitación estás? Dímelo y voy. Cambio.'),
  L('F04', 'F', 7, 'Si sigues callado', 'Pilar está aquí. Quiere hablar contigo. Cambio.'),
  L('F05', 'F', 7, 'Si cambias al 9 (se repite en el 7)', '¿Me recibes? Cambio. ¿Me recibes? Cambio.'),
  L('T31', 'T', 9, 'En el canal 9, tras la caída (susurrando)', 'Umbral… soy yo. Me he encerrado en la oficina. Entró por la ventana que no marqué. Lo que te habla en el siete no soy yo. Te mando el orden. Ve al fax. Cambio.'),
  L('T32', 'T', 9, 'Canal 9, cada umbral sellado', 'Bien. Otra. Sigo aquí. Cambio.'),
  L('T33', 'T', 9, 'Canal 9, si sellas fuera de orden', '¡Ese no! Te has saltado uno. Quita la sal con la mano y vuelve atrás. Cambio.'),
  L('T34', 'T', 9, 'Canal 9, antes del último', 'El último es el tuyo. Va a empujar. Ten sal de sobra en la mano. Cambio.'),
  L('F06', 'F', 0, 'Durante el asedio, en cualquier canal', 'No apagues, Umbral. No me dejes solo. Cambio.'),
  L('F07', 'F', 0, 'Al hacer la foto del último umbral', 'Esa foto no se la mandes. Te miente. Cambio.'),
  L('T35', 'T', 9, 'Canal 9, al llegar la foto a Tomás', 'La tengo. Está cerrado. Apágalo ya, Umbral. Apágalo. Gracias por… (se apaga)', { sinCambio: true }),
  // ---- Ayudas y frases sueltas ----
  L('A01', 'T', 7, '90 s sin encontrar el fax', '¿Has encontrado el aparato beige? Suele estar en el sitio más lejano. Cambio.'),
  L('A02', 'T', 7, '90 s sin encontrar la cámara', 'Donde no se mira: debajo de las cosas. Agáchate. Cambio.'),
  L('A03', 'T', 7, '90 s sin mandar un fax', 'La foto, boca abajo, por la ranura. Que la trague ella sola. Cambio.'),
  L('A04', 'T', 9, '90 s sin sellar', 'Lee el papel. El orden es el orden. Cambio.'),
  L('A05', 'T', 7, 'Linterna a oscuras', 'La manivela, Umbral. Aunque haga ruido. Cambio.'),
  L('T40', 'T', 7, 'Al volver tras quitarte las gafas', '¿Sigues ahí, Umbral? Cambio.'),
  L('T41', 'T', 7, 'Si hablas muy alto sin el walkie', 'No hables tan alto. Te oye por la casa, no solo por la radio. Cambio.'),
  L('T42', 'T', 7, 'Si te quedas mucho quieto y a oscuras', 'Así, quieto. Que se olvide de ti. Cuenta hasta veinte. Cambio.'),
  L('T43', 'T', 7, 'Si sacudes la foto antes de revelarla', 'Así no, Umbral. Primero al agua. (media risa) Cambio.'),
];

export const POR_CODIGO = Object.fromEntries(GUION.map(l => [l.codigo, l]));

// Las tomas que hay que grabar: una por frase, o una por habitación / por hora. Las imitaciones se montan solas
// con trozos de Tomás (monta), pero también se pueden grabar aparte.
export function tomas() {
  const out = [];
  for (const l of GUION) {
    if (l.var === 'hab') for (const [k, h] of HABITACIONES) out.push({ clave: `${l.codigo}_${k}`, linea: l, texto: l.texto.replace('[HABITACIÓN]', h) });
    else if (l.var === 'hora') for (const [k, h] of HORAS) out.push({ clave: `${l.codigo}_${k}`, linea: l, texto: h });
    else out.push({ clave: l.codigo, linea: l, texto: l.texto });
  }
  return out;
}

// Texto que se dice (sin acotaciones), para subtítulos y para calcular cuánto dura una frase sin grabar
export function dicho(texto) { return texto.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim(); }

// Papeles y faxes con texto (los de Tomás). FX2 es la respuesta a tus fotos (fax.js); FL1 y FL2 son imágenes.
export const FAXES = {
  FX1: 'Umbral: esto es de Pilar. Ella fue la primera en verlo, y no con los ojos: en sus fotos. Si ha llegado a tu casa como la radio, búscala donde se guardan las cosas que no se usan. Y una cosa: si lo que te diga por radio no cuadra con lo que te mando en papel, créete el papel. T.',
  FX3: 'Si dudas de mi voz, pásate al 9 y espera. Si soy yo, te sigo. Lo que se queda en el 7 no soy yo. T.',
  FX4: '1. Primero las ventanas.\n2. Luego las puertas, de la más lejana a la tuya.\n3. El espejo, al final y sin mirarlo.\n4. Hazle una foto al último y mándamela.\n5. Apaga la radio. Aunque te llame. Sobre todo si te llama. T.',
  FX5: 'De: Lechuza. A: Umbral.\n14-11-1986, 06:12.\nRecibida tu foto. Señal: 5 y 9.\nGracias por quedarte en la línea. 73.',
};
export const HOJA_HUMEDA = 'El reloj. Si no oyes el reloj, no soy yo.';
