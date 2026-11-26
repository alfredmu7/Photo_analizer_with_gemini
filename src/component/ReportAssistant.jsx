import React, { useState } from 'react';
import '../styles/ReportAssistant.css'; // Asegúrate de tener un archivo CSS para estilos adicionales

/**
 * ReportAssistant: Asistente virtual inteligente optimizado.
 * - Oculta temporalmente la capa difuminada al abrir el pop-up de conflictos para total legibilidad.
 * - Opciones de omitir, aclarar manualmente y selección de IDs en primer plano.
 */
const ReportAssistant = ({ previewData, setPreviewData, onComplete, onHighlightRow, onProcessingChange, stopRequestedRef }) => {
    const [assistantStep, setAssistantStep] = useState('Listo para iniciar análisis en vivo...');
    const [isProcessing, setIsProcessing] = useState(false);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [totalItems, setTotalItems] = useState(0);

    // Estado para controlar el Pop-up de resolución de conflictos en primer plano
    const [conflictModal, setConflictModal] = useState({
        isOpen: false,
        idActual: '',
        idSugerido: '',
        ubicacion: '',
        resolve: null
    });

    const convertBlobUrlToBase64 = (blobUrl) => {
        return new Promise((resolve) => {
            if (!blobUrl) return resolve(null);
            const img = new Image();
            img.crossOrigin = 'Anonymous';
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const MAX_WIDTH = 400; 
                const scale = img.width > MAX_WIDTH ? MAX_WIDTH / img.width : 1;
                canvas.width = img.width * scale;
                canvas.height = img.height * scale;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL('image/jpeg', 0.45));
            };
            img.onerror = () => resolve(null);
            img.src = blobUrl;
        });
    };

    const esConflictoRealDeTipeo = (id1, id2) => {
        const s1 = (id1 || "").toUpperCase().trim();
        const s2 = (id2 || "").toUpperCase().trim();
        if (!s1 || !s2 || s1 === s2) return false;

        const match1 = s1.match(/D(\d+)$/);
        const match2 = s2.match(/D(\d+)$/);
        if (match1 && match2) {
            if (match1[1] !== match2[1] && Math.abs(match1[1].length - match2[1].length) <= 1) {
                const base1 = s1.replace(/D\d+$/, '');
                const base2 = s2.replace(/D\d+$/, '');
                if (base1 === base2) return false; 
            }
        }

        const clean1 = s1.replace(/O/g, '0').replace(/[^A-Z0-9]/g, '');
        const clean2 = s2.replace(/O/g, '0').replace(/[^A-Z0-9]/g, '');
        
        if (Math.abs(clean1.length - clean2.length) === 1) {
            return clean1.includes(clean2) || clean2.includes(clean1);
        }

        return false;
    };
    
    const runSequentialAI = async () => {
        if (!previewData || previewData.length === 0) {
            setAssistantStep('⚠️ No hay elementos para procesar.');
            return;
        }

        setIsProcessing(true);
        if (onProcessingChange) onProcessingChange(true);
        
        let updatedList = JSON.parse(JSON.stringify(previewData));

        // Detección previa de huérfanas en la misma ubicación con errores tipográficos (O vs 0)
        let huboFfusionHuerfanas = false;
        for (let i = 0; i < updatedList.length; i++) {
            for (let j = i + 1; j < updatedList.length; j++) {
                const itemA = updatedList[i];
                const itemB = updatedList[j];

                if (itemA && itemB && itemA.ubi === itemB.ubi && itemA.ubi !== "No encontrado") {
                    const idA = (itemA.idSeleccionado || itemA.idOriginal || "").toUpperCase().replace(/O/g, '0');
                    const idB = (itemB.idSeleccionado || itemB.idOriginal || "").toUpperCase().replace(/O/g, '0');

                    if (idA === idB && itemA.fotos.length === 1 && itemB.fotos.length === 1) {
                        const fotoB = itemB.fotos[0];
                        fotoB.rol = 'despues';
                        itemA.fotos[0].rol = 'antes';
                        itemA.fotos.push(fotoB);
                        itemA.idSeleccionado = itemA.idOriginal.replace(/O/g, '0');
                        itemA.idAntes = itemA.idSeleccionado;
                        itemA.idDespues = itemA.idSeleccionado;

                        updatedList.splice(j, 1);
                        j--;
                        huboFfusionHuerfanas = true;
                    }
                }
            }
        }

        if (huboFfusionHuerfanas) {
            setPreviewData([...updatedList]);
        }

        const validIdsContext = updatedList.map(item => item.idOriginal || item.idSeleccionado).filter(Boolean);

        const indicesAProcesar = [];
        updatedList.forEach((item, idx) => {
            const fotos = item.fotos || [];
            const tieneAntes = fotos.some(f => f.rol === 'antes');
            const tieneDespues = fotos.some(f => f.rol === 'despues');
            const esParejaPerfecta = fotos.length === 2 && tieneAntes && tieneDespues;

            if (!esParejaPerfecta) {
                indicesAProcesar.push(idx);
            }
        });

        if (indicesAProcesar.length === 0) {
            setAssistantStep('✨ ¡Todas las parejas están completas! No se requiere análisis.');
            setIsProcessing(false);
            if (onProcessingChange) onProcessingChange(false);
            if (onComplete) onComplete(updatedList);
            return;
        }

        setTotalItems(indicesAProcesar.length);
        let contadorActual = 0;

        try {
            for (let indexLoop = 0; indexLoop < indicesAProcesar.length; indexLoop++) {
                if (stopRequestedRef && stopRequestedRef.current) {
                    setAssistantStep('⏹️ Proceso detenido por el usuario.');
                    break;
                }

                const i = indicesAProcesar[indexLoop];
                contadorActual++;
                setCurrentIndex(contadorActual);

                const item = updatedList[i];
                if (!item) continue;

                setAssistantStep(`🤖 Analizando anomalía ${contadorActual} de ${indicesAProcesar.length} (ID: ${item.idOriginal || 'Sin ID'})...`);

                if (onHighlightRow) onHighlightRow(item.idOriginal);

                const fotosBase64 = [];
                if (item.fotos && item.fotos.length > 0) {
                    for (const foto of item.fotos) {
                        if (foto.blobData) {
                            const b64 = await convertBlobUrlToBase64(foto.blobData);
                            if (b64) {
                                fotosBase64.push({ rol: foto.rol, blobData: b64 });
                            }
                        }
                    }
                }

                const response = await fetch('/.netlify/functions/ai-fix-single-item', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ 
                        item: {
                            ...item,
                            fotosBase64: fotosBase64,
                            contextoIdsValidos: validIdsContext
                        } 
                    })
                });

                if (stopRequestedRef && stopRequestedRef.current) {
                    setAssistantStep('⏹️ Proceso detenido por el usuario.');
                    break;
                }

                if (response.ok) {
                    const result = await response.json();
                    let nuevoIdSugerido = (result.correctedId || item.idOriginal).trim().toUpperCase();

                    const normalizarId = (id) => (id || "").toUpperCase().replace(/O/g, '0').replace(/[^A-Z0-9]/g, '');
                    const nuevoIdNormalizado = normalizarId(nuevoIdSugerido);

                    let indiceDuplicado = updatedList.findIndex(
                        (r, idx) => idx !== i && normalizarId(r.idSeleccionado || r.idOriginal) === nuevoIdNormalizado
                    );

                    if (indiceDuplicado === -1) {
                        const posibleConflictoIdx = updatedList.findIndex((r, idx) => {
                            if (idx === i) return false;
                            const idComparar = r.idSeleccionado || r.idOriginal;
                            return esConflictoRealDeTipeo(idComparar, nuevoIdSugerido);
                        });

                        if (posibleConflictoIdx !== -1) {
                            const idExistente = updatedList[posibleConflictoIdx].idSeleccionado || updatedList[posibleConflictoIdx].idOriginal;
                            
                            // 🪟 DISPARAR POP-UP: Ocultamos temporalmente el difuminado de fondo llamando a onProcessingChange(false)
                            const eleccionUsuario = await new Promise((resolve) => {
                                if (onProcessingChange) onProcessingChange(false); // Oculta el blur/gris mientras espera tu respuesta
                                setConflictModal({
                                    isOpen: true,
                                    idActual: nuevoIdSugerido,
                                    idSugerido: idExistente,
                                    ubicacion: item.ubi || 'Sin ubicación',
                                    resolve: (val) => {
                                        if (onProcessingChange) onProcessingChange(true); // Reactiva el estado al cerrar el pop-up
                                        resolve(val);
                                    }
                                });
                            });

                            if (eleccionUsuario === 'OMITIR') {
                                indiceDuplicado = -1;
                            } else if (eleccionUsuario) {
                                nuevoIdSugerido = eleccionUsuario.trim().toUpperCase();
                                const idNormElegido = normalizarId(nuevoIdSugerido);
                                indiceDuplicado = updatedList.findIndex(
                                    (r, idx) => idx !== i && normalizarId(r.idSeleccionado || r.idOriginal) === idNormElegido
                                );
                            }
                        }
                    }

                    if (indiceDuplicado !== -1) {
                        const itemDestino = updatedList[indiceDuplicado];
                        item.fotos.forEach(fotoNueva => {
                            const yaExiste = itemDestino.fotos.some(f => f.blobData === fotoNueva.blobData);
                            if (!yaExiste) {
                                itemDestino.fotos.push(fotoNueva);
                            }
                        });
                        updatedList.splice(i, 1);
                        for(let k = 0; k < indicesAProcesar.length; k++) {
                            if (indicesAProcesar[k] > i) indicesAProcesar[k]--;
                        }
                    } else {
                        updatedList[i] = {
                            ...updatedList[i],
                            idSeleccionado: nuevoIdSugerido,
                            idAntes: nuevoIdSugerido,
                            idDespues: nuevoIdSugerido,
                            fecha: result.assignedDate || updatedList[i].fecha
                        };
                    }
                    
                    setPreviewData([...updatedList]);
                }

                await new Promise(r => setTimeout(r, 200));
            }

            if (onHighlightRow) onHighlightRow(null);
            
            if (stopRequestedRef && stopRequestedRef.current) {
                setAssistantStep('⏹️ Proceso detenido.');
            } else {
                setAssistantStep('✨ ¡Análisis de anomalías completado con éxito!');
            }

            setIsProcessing(false);
            if (onProcessingChange) onProcessingChange(false);
            if (onComplete) onComplete(updatedList);

        } catch (error) {
            console.error('Error en el proceso secuencial de IA:', error);
            setAssistantStep('❌ Error durante el procesamiento en vivo.');
            setIsProcessing(false);
            if (onProcessingChange) onProcessingChange(false);
        }
    };

    return (
        <div style={{
            background: 'linear-gradient(135deg, #1e293b, #0f172a)',
            color: '#f8fafc',
            padding: '12px 18px',
            borderRadius: '12px',
            marginBottom: '15px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            border: '1px solid #334155',
            position: 'relative'
        }}>
            {/* 🪟 POP-UP MODAL DE RESOLUCIÓN DE CONFLICTOS (GARANTIZADO EN PRIMER PLANO CON Z-INDEX 10005) */}
            {conflictModal.isOpen && (
                <div style={{
                    position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
                    background: 'rgba(0, 0, 0, 0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    zIndex: 10005, backdropFilter: 'blur(3px)'
                }}>
                    <div style={{
                        background: '#1e293b', padding: '24px', borderRadius: '12px', width: '420px',
                        border: '1px solid #475569', boxShadow: '0 15px 35px rgba(0,0,0,0.7)', display: 'flex', flexDirection: 'column', gap: '15px', color: '#f8fafc'
                    }}>
                        <h3 style={{ margin: 0, color: '#facc15', fontSize: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span>⚠️</span> Discrepancia o Posible Error de Tipeo
                        </h3>
                        <p style={{ margin: 0, fontSize: '13px', color: '#cbd5e1', lineHeight: '1.4' }}>
                            Se detectó una posible variación por error humano entre el ID analizado y uno existente en la ubicación <b>{conflictModal.ubicacion}</b>. ¿Cómo deseas proceder?
                        </p>
                        
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '5px' }}>
                            <button 
                                type="button"
                                onClick={() => conflictModal.resolve(conflictModal.idActual)}
                                style={{ padding: '10px', background: '#3b82f6', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer', textAlign: 'left', fontSize: '12px' }}
                            >
                                👉 Usar ID detectado: <b>{conflictModal.idActual}</b>
                            </button>
                            <button 
                                type="button"
                                onClick={() => conflictModal.resolve(conflictModal.idSugerido)}
                                style={{ padding: '10px', background: '#10b981', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer', textAlign: 'left', fontSize: '12px' }}
                            >
                                👉 Usar ID existente: <b>{conflictModal.idSugerido}</b>
                            </button>
                            
                            <div style={{ display: 'flex', gap: '8px', marginTop: '5px' }}>
                                <button 
                                    type="button"
                                    onClick={() => {
                                        const custom = prompt("Escribe el ID correcto con el que deseas unificarlo:");
                                        if (custom) conflictModal.resolve(custom);
                                    }}
                                    style={{ flex: 1, padding: '8px', background: '#64748b', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer', fontSize: '11px' }}
                                >
                                    ✏️ Aclarar Manualmente
                                </button>
                                <button 
                                    type="button"
                                    onClick={() => conflictModal.resolve('OMITIR')}
                                    style={{ flex: 1, padding: '8px', background: '#ef4444', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer', fontSize: '11px' }}
                                >
                                    ❌ Omitir y Separar
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '18px' }}>👋</span>
                    <span style={{ fontWeight: '600', fontSize: '13px', letterSpacing: '0.6px' }}>Soy Hex, tu asistente de IA</span>
                </div>

                <button
    type="button"
    onClick={runSequentialAI}
    disabled={isProcessing}
    title="Hex puede organizar por ti los ids y fotos de cada dispositivo y dejarlos listos para el informe."
        style={{
        backgroundColor: isProcessing ? '#64748b' : '#3b82f6',
        color: '#ffffff',
        border: 'none',
        padding: '8px 18px',
        // Efecto de borde orgánico / líquido inicial
        borderRadius: '30px 20px 40px 20px',
        fontSize: '12px',
        fontWeight: '700',
        cursor: isProcessing ? 'not-allowed' : 'pointer',
        fontFamily: "'Plus Jakarta Sans', sans-serif",
        boxShadow: '0 4px 15px rgba(59, 130, 246, 0.4)',
        // Animación fluida continua usando CSS keyframes incrustados
        animation: isProcessing ? 'none' : 'liquidButton 4s ease-in-out infinite',
        transition: 'all 0.3s ease',
    }}
>
    {isProcessing ? `Analizando (${currentIndex}/${totalItems})...` : "¿Lo hago por ti?"}
</button>
            </div>

            <div style={{
                fontSize: '11px',
                color: '#38bdf8',
                backgroundColor: '#090d16',
                padding: '8px 12px',
                borderRadius: '8px',
                fontFamily: 'monospace',
                border: '1px solid #1e293b',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
            }}>
                <span>Status: {assistantStep}</span>
                {isProcessing && (
                    <span style={{ animation: 'pulse 1s infinite', color: '#facc15' }}>
                        ● IA Activa
                    </span>
                )}
            </div>
        </div>
    );
};

export default ReportAssistant;