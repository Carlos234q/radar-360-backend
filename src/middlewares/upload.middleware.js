import multer from "multer";

// Almacenar el archivo temporalmente en el buffer de memoria
const storage = multer.memoryStorage();

// Filtrar para permitir únicamente formatos Excel (.xlsx y .xls)
const fileFilter = (req, file, cb) => {
  const allowedMimeTypes = [
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", // .xlsx
    "application/vnd.ms-excel", // .xls
    "application/octet-stream", // Fallback para algunos navegadores / sistemas
  ];

  const ext = file.originalname.split(".").pop().toLowerCase();
  if (allowedMimeTypes.includes(file.mimetype) || ext === "xlsx" || ext === "xls") {
    cb(null, true);
  } else {
    cb(new Error("Formato de archivo inválido. Solo se permiten archivos Excel (.xlsx, .xls)"), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // Limite de 10MB
  },
});

export default upload;
