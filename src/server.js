const express = require('express');
const cors = require('cors');
require('dotenv').config();

const clientesRoutes = require('./routes/clientes.routes');
const admisionRoutes = require('./routes/admision.routes');

const app = express();

app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
    res.json({
        mensaje: 'Radar 360 Backend funcionando correctamente',
        modulos: ['Clientes', 'Admision']
    });
});

app.use('/api/clientes', clientesRoutes);
app.use('/api/admision', admisionRoutes);

const PORT = process.env.PORT || 4000;

app.listen(PORT, () => {
    console.log(`Servidor corriendo en http://localhost:${PORT}`);
});