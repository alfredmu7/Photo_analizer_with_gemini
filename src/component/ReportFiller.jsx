import React, { useState, useEffect, useRef } from 'react';
import PizZip from 'pizzip';
import Docxtemplater from 'docxtemplater';
import ImageModule from 'docxtemplater-image-module-free'; 
import { saveAs } from 'file-saver';
import ReportItemList from './ReportItemList';
import ReportAssistant from './ReportAssistant';
import logoJCI from '../assets/logoJCIcompleto.png';
import '../styles/ReportFiller.css'; 

import wordIcon from '../assets/word.png';
import undo from '../assets/undo.png';

const ReportFiller = ({ results, type, templatePath, className, system = 'GENERAL' }) => {
    const [showModal, setShowModal] = useState(false);
    const [previewData, setPreviewData] = useState([]);
    const [isProcessing, setIsProcessing] = useState(false);
    
    // 🛑 ESTADO Y REFERENCIA PARA DETENER EL PROCESO MASIVO DE LA IA
    const [stopRequested, setStopRequested] = useState(false);
    const stopRequestedRef = useRef(false);

    // 🌟 ESTADO PARA EL RESALTADO EN VIVO DE LA FILA QUE MANIPULA LA IA
    const [highlightedRowId, setHighlightedRowId] = useState(null);

    // ESTADOS: FILTRADO E HISTORIAL PARA UNDO
    const [searchTerm, setSearchTerm] = useState("");
    const [history, setHistory] = useState([]); 

    // --- EFECTO: SINCRONIZACIÓN DE FOTOS ENTRANTES (CON FILTRO ESTRICTO DE DUPLICADOS) ---
    useEffect(() => {
        if (results && results.length > 0) {
            const sincronizarFotosEntrantes = () => {
                const today = new Date().toISOString().split('T')[0];
                let currentItems = JSON.parse(JSON.stringify(previewData)); // Copia profunda segura
                let huboCambios = false;

                for (const res of results) {
                    if (!res || !res.id) continue;
                    const currentNormalized = normalizeIdForMatching(res.id);

                    const archivoAGuardar = res.originalFile || res.thumb;
                    const blobUrlGenerado = fileToBlobUrl(archivoAGuardar);

                    if (!blobUrlGenerado) continue;

                    // Buscar si ya existe una fila para este ID normalizado
                    const filaExistenteIdx = currentItems.findIndex(
                        item => normalizeIdForMatching(item.idOriginal || item.idSeleccionado) === currentNormalized
                    );

                    if (filaExistenteIdx !== -1) {
                        const itemDestino = currentItems[filaExistenteIdx];
                        
                        // 🛑 VALIDACIÓN ESTRICTA: Verificar si esta foto exacta ya existe en la fila (por blobData o nombre de archivo)
                        const yaTieneLaFoto = itemDestino.fotos.some(
                            f => f.blobData === blobUrlGenerado || (res.fileName && f.fileName === res.fileName)
                        );
                        
                        if (!yaTieneLaFoto) {
                            const cantidadFotos = itemDestino.fotos.length;
                            itemDestino.fotos.push({
                                blobData: blobUrlGenerado,
                                fileName: res.fileName,
                                rol: cantidadFotos === 1 ? 'despues' : 'ninguno',
                                idDetectadoOCR: res.id
                            });
                            huboCambios = true;
                        }
                    } else {
                        // Si no existe la fila, la creamos nueva con su primera foto como 'antes'
                        currentItems.push({
                            idOriginal: res.id,
                            idSeleccionado: res.id,
                            idAntes: res.id,
                            idDespues: res.id,
                            ubi: res.masterInfo?.UBICACION || "No encontrado",
                            fecha: today,
                            fotos: [{
                                blobData: blobUrlGenerado,
                                fileName: res.fileName,
                                rol: 'antes',
                                idDetectadoOCR: res.id
                            }]
                        });
                        huboCambios = true;
                    }
                }

                if (huboCambios) {
                    setPreviewData(currentItems);
                }
            };

            sincronizarFotosEntrantes();
        }
    }, [results]);

    const saveToHistory = (currentState) => {
        setHistory(prev => [...prev, JSON.parse(JSON.stringify(currentState))]);
    };

    const handleUndo = () => {
        if (history.length === 0) return;
        const previousState = history[history.length - 1];
        setHistory(prev => prev.slice(0, -1));
        setPreviewData(previousState);
    };

    // Función para detener el proceso masivo en curso de forma inmediata
    const handleStopProcess = () => {
        stopRequestedRef.current = true;
        setStopRequested(true);
        setIsProcessing(false);
    };

    const fileToBlobUrl = (fileOrBlobUrl) => {
        if (!fileOrBlobUrl) return null;
        if (fileOrBlobUrl instanceof File || fileOrBlobUrl instanceof Blob) {
            return URL.createObjectURL(fileOrBlobUrl);
        }
        return fileOrBlobUrl;
    };

    const convertBlobUrlToBase64 = (blobUrl) => {
        return new Promise((resolve) => {
            if (!blobUrl) return resolve(null);
            const img = new Image();
            img.crossOrigin = 'Anonymous';
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const MAX_WIDTH = 900; 
                const scale = img.width > MAX_WIDTH ? MAX_WIDTH / img.width : 1;
                canvas.width = img.width * scale;
                canvas.height = img.height * scale;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL('image/jpeg', 0.65));
            };
            img.onerror = () => resolve(null);
            img.src = blobUrl;
        });
    };

    const applyWatermark = (base64Src, dateStr) => {
        return new Promise((resolve) => {
            if (!base64Src || !dateStr) return resolve(null);

            const img = new Image();
            img.src = base64Src;
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const MAX_WIDTH = 900;
                const scale = img.width > MAX_WIDTH ? MAX_WIDTH / img.width : 1;
                canvas.width = img.width * scale;
                canvas.height = img.height * scale;
                
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

                const logo = new Image();
                logo.src = logoJCI;
                logo.onload = () => {
                    const stampHeight = canvas.height * 0.15;
                    const [year, month, day] = dateStr.split("-");
                    const formattedDate = `${day}-${month}-${year?.slice(-2) || ""}`;
                    
                    const fontSize = Math.floor(stampHeight * 0.28);
                    ctx.font = `bold ${fontSize}px Arial`;
                    ctx.textBaseline = "middle";
                    
                    const dateWidth = ctx.measureText(formattedDate).width;
                    const dateX = canvas.width - dateWidth - (canvas.width * 0.04);
                    const logoH = stampHeight;
                    const logoW = logoH * (logo.width / logo.height);
                    const logoX = dateX - logoW - (canvas.width * 0.015);
                    const logoY = canvas.height - logoH - (canvas.height * 0.02);

                    ctx.strokeStyle = "white";
                    ctx.lineWidth = fontSize * 0.12;
                    ctx.strokeText(formattedDate, dateX, logoY + (stampHeight / 2));
                    ctx.fillStyle = "black";
                    ctx.fillText(formattedDate, dateX, logoY + (stampHeight / 2));
                    ctx.drawImage(logo, logoX, logoY, logoW, logoH);

                    resolve(canvas.toDataURL('image/jpeg', 0.70));
                };
                logo.onerror = () => resolve(canvas.toDataURL('image/jpeg', 0.70));
            };
            img.onerror = () => resolve(null);
        });
    };

    const normalizeIdForMatching = (id) => {
        if (!id) return "";
        return id.toUpperCase().replace(/([A-Z])0+/g, '$1').replace(/[^A-Z0-9]/g, '');
    };

    const handleRemoveItem = (idOriginal) => {
        saveToHistory(previewData); 
        const updated = previewData.filter(item => item.idOriginal !== idOriginal);
        setPreviewData(updated);
    };

    const openConfig = () => {
        setSearchTerm(""); 
        setHistory([]); 
        setStopRequested(false);
        stopRequestedRef.current = false;
        setShowModal(true);
    };

    const handleRoleChange = (idOriginal, fotoIdx, nuevoRol) => {
        saveToHistory(previewData); 
        setPreviewData(prev => prev.map((item) => {
            if (item.idOriginal !== idOriginal) return item;
            const updatedFotos = item.fotos.map((f, fIdx) => {
                if (fIdx === fotoIdx) return { ...f, rol: nuevoRol };
                if (nuevoRol !== 'ninguno' && f.rol === nuevoRol) return { ...f, rol: 'ninguno' };
                return f;
            });
            return { ...item, fotos: updatedFotos };
        }));
    };

  const handleIdSelection = (idOriginal, valorNuevo) => {
        saveToHistory(previewData);
        if (!valorNuevo) return;
        const targetValue = valorNuevo.trim().toUpperCase();

        setPreviewData(prev => {
            // 1. Encontramos el ítem actual que se está modificando
            const itemActual = prev.find(r => r.idOriginal === idOriginal);
            if (!itemActual) return prev;

            // 2. Buscamos si ya existe OTRO ítem distinto con ese mismo ID seleccionado (en cualquier página)
            const indiceExistente = prev.findIndex(
                r => r.idOriginal !== idOriginal && r.idSeleccionado.toUpperCase() === targetValue
            );

            if (indiceExistente !== -1) {
                // FUSIÓN GLOBAL: Encontramos un duplicado en otra página o sección
                const copiaPrev = [...prev];
                const itemDestino = copiaPrev[indiceExistente];

                // Combinamos las fotos asegurando que no se dupliquen las referencias visuales
                itemActual.fotos.forEach(fotoNueva => {
                    const yaExisteFoto = itemDestino.fotos.some(f => f.blobData === fotoNueva.blobData);
                    if (!yaExisteFoto) {
                        itemDestino.fotos.push(fotoNueva);
                    }
                });

                // Filtramos y eliminamos el ítem duplicado que fue fusionado
                return copiaPrev.filter(r => r.idOriginal !== idOriginal);
            } else {
                // Si no hay otro igual, actualizamos su ID normalmente en todo el estado global
                return prev.map(row => 
                    row.idOriginal === idOriginal 
                        ? { ...row, idSeleccionado: targetValue, idAntes: targetValue, idDespues: targetValue } 
                        : row
                );
            }
        });
    };

    const handleDateChange = (idOriginal, nuevaFecha) => {
        setPreviewData(prev => prev.map((row) => 
            row.idOriginal === idOriginal ? { ...row, fecha: nuevaFecha } : row
        ));
    };

    const clearProgress = () => {
        if (window.confirm("¿Seguro que deseas limpiar los elementos actuales?")) {
            setPreviewData([]);
            setHistory([]);
        }
    };

    // --- GENERACIÓN DE INFORME EN LOTES ---
    const generateFinalReport = async () => {
        if (previewData.length === 0) {
            alert("No hay datos para generar el informe.");
            return;
        }

        setIsProcessing(true);
        stopRequestedRef.current = false;
        setStopRequested(false);

        try {
            const response = await fetch(templatePath);
            const content = await response.arrayBuffer();
            const zip = new PizZip(content);
            const transparentPixelBase64 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

            const imageOptions = {
                centered: true,
                getImage: (tagValue) => window.atob((tagValue || transparentPixelBase64).replace(/^data:image\/[a-z]+;base64,/, "")),
                getSize: (img, tagValue) => {
                    if (!tagValue || tagValue === transparentPixelBase64) return [1, 1];
                    const ALTURA_FIJA = 85; 
                    if (img?.width && img?.height) {
                        const aspect = img.width / img.height;
                        const wProp = Math.round(ALTURA_FIJA * aspect);
                        return wProp > 120 ? [120, Math.round(120 / aspect)] : [wProp, ALTURA_FIJA];
                    }
                    return [115, 85];
                }
            };

            const imgModule = new ImageModule(imageOptions);
            imgModule.options.dataType = 'string'; 

            const doc = new Docxtemplater();
            doc.attachModule(imgModule); 
            doc.loadZip(zip);

            const cleanReportData = [];
            const BATCH_SIZE = 20;
            
            for (let i = 0; i < previewData.length; i += BATCH_SIZE) {
                if (stopRequestedRef.current) break;
                const batch = previewData.slice(i, i + BATCH_SIZE);
                
                for (const item of batch) {
                    if (stopRequestedRef.current) break;
                    const fotoAntesObj = item.fotos.find(f => f.rol === 'antes');
                    const fotoDespuesObj = item.fotos.find(f => f.rol === 'despues');

                    const base64AntesCrudo = fotoAntesObj?.blobData ? await convertBlobUrlToBase64(fotoAntesObj.blobData) : null;
                    const base64DespuesCrudo = fotoDespuesObj?.blobData ? await convertBlobUrlToBase64(fotoDespuesObj.blobData) : null;

                    const base64Antes = base64AntesCrudo ? await applyWatermark(base64AntesCrudo, item.fecha) : null;
                    const base64Despues = base64DespuesCrudo ? await applyWatermark(base64DespuesCrudo, item.fecha) : null;

                    let fechaFormateadaTabla = "";
                    if (item.fecha) {
                        const [year, month, day] = item.fecha.split("-");
                        fechaFormateadaTabla = `${day}-${month}-${year}`;
                    }

                    cleanReportData.push({
                        item: (cleanReportData.length + 1).toString().padStart(3, '0'),
                        fecha: fechaFormateadaTabla,
                        id: item.idSeleccionado || "", 
                        ubi: item.ubi || "",
                        foto_antes: base64Antes || transparentPixelBase64,
                        foto_despues: base64Despues || transparentPixelBase64
                    });
                }
                await new Promise(resolve => setTimeout(resolve, 10));
            }

            if (!stopRequestedRef.current) {
                doc.setData({
                    reporte: cleanReportData,
                    tipo_otrosi: type,
                    fecha_generacion: new Date().toLocaleDateString('es-CO')
                });

                doc.render();
                const out = doc.getZip().generate({ 
                    type: 'blob', 
                    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                    compression: 'DEFLATE' 
                });
                saveAs(out, `Informe_${system}_${type}.docx`);
                setShowModal(false);
            }
        } catch (error) {
            console.error(error);
            alert("Error al generar el documento.");
        }
        setIsProcessing(false);
    };

    const queryClean = searchTerm.trim().toUpperCase();
    const filteredData = previewData.filter(row => {
        if (queryClean.length < 2) return true;
        return (
            row.idOriginal?.toUpperCase().includes(queryClean) ||
            row.idSeleccionado?.toUpperCase().includes(queryClean)
        );
    });

    return (
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <button className={className} onClick={openConfig} disabled={isProcessing}>
                <img src={wordIcon} alt="W" style={{ width: '20px', marginRight: '8px' }} />
                {isProcessing ? "Cargando..." : `${type} ${previewData.length > 0 ? `(${previewData.length})` : ''}`}
            </button>

            {showModal && (
                <div className="report-modal-overlay" style={{ position: 'relative' }}>
                    
                    {/* 🛑 CAPA TRANSLÚCIDA GRISÁCEA QUE PERMITE VER LOS MOVIMIENTOS EN VIVO */}
                    {isProcessing && (
                        <div style={{
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            width: '100%',
                            height: '100%',
                            backgroundColor: 'rgba(15, 23, 42, 0.35)', // Fondo grisáceo oscuro translúcido
                            backdropFilter: 'blur(1px)', // Suave efecto cristal para ver la tabla detrás
                            zIndex: 9999,
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'flex-start',
                            paddingTop: '20px',
                            borderRadius: '12px',
                            pointerEvents: 'none' // Permite ver a través pero mantiene los eventos controlados
                        }}>
                            <div style={{
                                pointerEvents: 'auto', // Permite hacer clic en el botón detener
                                backgroundColor: '#1e293b',
                                border: '1px solid #334155',
                                padding: '8px 20px',
                                borderRadius: '25px',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '15px',
                                boxShadow: '0 8px 20px rgba(0,0,0,0.35)'
                            }}>
                                <span style={{ color: '#38bdf8', fontSize: '12px', fontWeight: '600' }}>
                                    ⚡ Estoy organizando el informe, Dame un momento...
                                </span>
                                <button
                                    type="button"
                                    onClick={handleStopProcess}
                                    style={{
                                        backgroundColor: '#ef4444',
                                        color: 'white',
                                        border: 'none',
                                        padding: '6px 16px',
                                        borderRadius: '20px',
                                        fontWeight: '700',
                                        fontSize: '11px',
                                        cursor: 'pointer',
                                        boxShadow: '0 2px 8px rgba(239, 68, 68, 0.4)',
                                    }}
                                >
                                    🛑 Detener
                                </button>
                            </div>
                        </div>
                    )}

                    <div className="report-modal-content">
                        
                        {/* CABECERA DEL MODAL */}
                        <div className="report-modal-header" style={{ display: 'flex', flexDirection: 'column', gap: '10px', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                                <h3 style={{ margin: 0 }}>Elaboración de informe: {type}</h3>
                                
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                    <button
                                        onClick={handleUndo}
                                        disabled={history.length === 0}
                                        style={{
                                            background: 'transparent',
                                            border: 'none',
                                            padding: '4px 1px',
                                            cursor: history.length > 0 ? 'pointer' : 'not-allowed',
                                            display: 'flex',
                                            alignItems: 'center',
                                            opacity: history.length > 0 ? 1 : 0.35,
                                            transition: 'opacity 0.2s ease, transform 0.1s ease',
                                        }}
                                        title={history.length > 0 ? `Deshacer último cambio` : "No hay cambio para deshacer"}
                                    >
                                        <img src={undo} alt="Deshacer" style={{ width: '22px', height: '22px', objectFit: 'contain' }} />
                                        {history.length > 0 && (
                                            <span style={{ fontSize: '10px', color: '#b1b1b1', fontWeight: '400', marginLeft: '2px' }}>
                                                {history.length}
                                            </span>
                                        )}
                                    </button>
                                </div>
                            </div>

                            {/* BARRA DE FILTRADO */}
                            <div style={{ width: '100%', position: 'relative', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                <div style={{ width: '100%', position: 'relative' }}>
                                    <input 
                                        type="text"
                                        placeholder="¿Qué ID necesitas encontrar?"
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                        style={{
                                            width: '100%',
                                            padding: '12px 12px',
                                            fontSize: '12px',
                                            borderRadius: '25px',
                                            border: '1px solid #cbd5e1',
                                            outline: 'none',
                                            boxSizing: 'border-box',
                                            backgroundColor: '#f0f0f0',
                                        }}
                                    />
                                    {searchTerm && (
                                        <button 
                                            onClick={() => setSearchTerm("")}
                                            style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
                                        >
                                            ✕
                                        </button>
                                    )}
                                </div>

                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', padding: '0 4px' }}>
                                    <span style={{ fontSize: '10px', color: '#9da2a8', fontWeight: '500' }}>
                                        Mostrando {filteredData.length} de {previewData.length} ítems
                                    </span>

                                    {previewData.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={clearProgress}
                                            style={{
                                                background: 'transparent',
                                                border: 'none',
                                                color: '#f43f5e',
                                                fontSize: '11px',
                                                fontWeight: '600',
                                                cursor: 'pointer',
                                                padding: '2px 6px',
                                                borderRadius: '4px',
                                                opacity: 0.75
                                            }}
                                            title="Vaciar listado completo"
                                        >
                                            🗑️️ Limpiar listado
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* ⚡ ASISTENTE VIRTUAL CONECTADO CON REF Y ESTADO */}
                        <ReportAssistant 
                            previewData={previewData} 
                            setPreviewData={setPreviewData} 
                            onHighlightRow={(id) => setHighlightedRowId(id)}
                            onComplete={(updatedData) => {
                                console.log("El asistente estructuró y corrigió los ítems:", updatedData);
                                setHighlightedRowId(null);
                            }}
                            onProcessingChange={(status) => setIsProcessing(status)}
                            stopRequestedRef={stopRequestedRef}
                        />

                        {/* COMPONENTE HIJO CON LA LISTA (Recibe el ID resaltado) */}
                        <ReportItemList 
                            filteredData={filteredData}
                            previewData={previewData}
                            highlightedRowId={highlightedRowId}
                            handleRemoveItem={handleRemoveItem}
                            handleIdSelection={handleIdSelection}
                            handleDateChange={handleDateChange}
                            handleRoleChange={handleRoleChange}
                            setPreviewData={setPreviewData}
                            searchTerm={searchTerm}
                        />

                        {/* ACCIONES DEL MODAL */}
<div className="report-modal-actions">
    <button 
        type="button" 
        onClick={() => setShowModal(false)} 
        className="report-btn-cancel" 
        disabled={isProcessing}
    >
        Cerrar
    </button>
    
    <button 
        type="button" // 👈 ¡Añade esto aquí para evitar que actúe como submit o active eventos involuntarios!
        onClick={generateFinalReport} 
        className="report-btn-confirm" 
        disabled={isProcessing || previewData.length === 0}
    >
        {isProcessing ? "Procesando..." : "Generar informe"}
    </button>
</div>

                    </div>
                </div>
            )}
        </div>
    );
};

export default ReportFiller;