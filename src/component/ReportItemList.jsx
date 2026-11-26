import React, { useState, useEffect } from 'react';
import '../styles/ReportItemList.css';

/**
 * Componente independiente para renderizar y paginar los elementos del informe.
 * Evita que el DOM colapse al manejar más de 150 elementos simultáneamente.
 */
const ReportItemList = ({ 
    filteredData, 
    previewData, 
    handleRemoveItem, 
    handleIdSelection, 
    handleDateChange, 
    handleRoleChange, 
    setPreviewData, 
    searchTerm 
}) => {
    // --- ESTADOS DE PAGINACIÓN LOCAL ---
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 5;

    // Estado local para controlar la edición individual rápida de un ID por foto/fila omitida
    const [editingCustomId, setEditingCustomId] = useState({});

    // Resetea la página a 1 cada vez que cambia el filtro de búsqueda o los datos filtrados
    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm, filteredData.length]);

    // Cálculo de los elementos visibles en la página actual
    const totalPages = Math.ceil(filteredData.length / itemsPerPage) || 1;
    const safeCurrentPage = Math.min(currentPage, totalPages);
    
    const indexOfLastItem = safeCurrentPage * itemsPerPage;
    const indexOfFirstItem = indexOfLastItem - itemsPerPage;
    const currentItems = filteredData.slice(indexOfFirstItem, indexOfLastItem);

    // Manejador para actualizar un ID personalizado de forma individual
    const handleCustomIdChange = (idOriginal, value) => {
        setEditingCustomId(prev => ({ ...prev, [idOriginal]: value }));
    };

    /**
     * ⚡ FUNCIÓN DE AUTO-EMPAREJAMIENTO GLOBAL (Independiente de la Paginación):
     * Al cambiar o asignar un nuevo ID, busca en TODO el estado global (`previewData`) 
     * si ya existe otro registro con ese mismo ID (incluso en otra página). 
     * Si lo encuentra, fusiona las fotos y elimina el duplicado automáticamente.
     */
    const handleSaveAndMergeCustomId = (idOriginal) => {
        const nuevoValor = editingCustomId[idOriginal];
        if (!nuevoValor || nuevoValor.trim() === '') return;

        const targetValue = nuevoValor.trim().toUpperCase();

        setPreviewData(prev => {
            // 1. Encontramos el ítem actual que se está editando en el dataset global
            const itemActual = prev.find(r => r.idOriginal === idOriginal);
            if (!itemActual) return prev;

            // 2. Buscamos en TODO el array global (`prev`) si ya existe OTRO ítem distinto con ese mismo ID seleccionado
            const indiceExistente = prev.findIndex(r => r.idOriginal !== idOriginal && r.idSeleccionado.toUpperCase() === targetValue);

            if (indiceExistente !== -1) {
                // FUSIÓN GLOBAL: Combinamos las fotos del ítem actual en el ítem existente (esté en la página que esté)
                const copiaPrev = [...prev];
                const itemDestino = copiaPrev[indiceExistente];

                // Añadimos las fotos asegurándonos de no duplicar referencias idénticas de blobData
                itemActual.fotos.forEach(fotoNueva => {
                    const yaExisteFoto = itemDestino.fotos.some(f => f.blobData === fotoNueva.blobData);
                    if (!yaExisteFoto) {
                        itemDestino.fotos.push(fotoNueva);
                    }
                });

                // Eliminamos el ítem antiguo que originó la edición ya que se fusionó globalmente
                return copiaPrev.filter(r => r.idOriginal !== idOriginal);
            } else {
                // Si no hay otro igual en todo el sistema, simplemente actualizamos su ID con normalidad a nivel global
                return prev.map(row => row.idOriginal === idOriginal ? { ...row, idSeleccionado: targetValue, idAntes: targetValue, idDespues: targetValue } : row);
            }
        });

        // Limpiamos el estado de edición local para este ID
        setEditingCustomId(prev => {
            const copia = { ...prev };
            delete copia[idOriginal];
            return copia;
        });
    };

    return (
        <div className="report-modal-table-container">
            {filteredData.length > 0 ? (
                <>
                    {/* Renderizado exclusivo de los ítems de la página actual */}
                    {currentItems.map((row) => {
                        const radioGroupKey = `ids-${row.idOriginal}`;
                        
                        // CORRECCIÓN: Se usa .some() para que se active tan pronto como CUALQUIER foto sea omitida ('ninguno')
                        const isOmitted = row.fotos.some(f => f.rol === 'ninguno');
                        const customIdValue = editingCustomId[row.idOriginal] !== undefined ? editingCustomId[row.idOriginal] : row.idSeleccionado;

                        return (
                            <div key={row.idOriginal} className="report-dispositivo-block" style={{ position: 'relative' }}>
                                
                                {/* Botón para eliminar un ítem completo */}
                                <button 
                                    type="button"
                                    onClick={() => handleRemoveItem(row.idOriginal)}
                                    style={{
                                        position: 'absolute', top: '8px',  background: 'transparent', color: '#d82417a4', border: 'none', fontSize: '16px',  fontWeight: 'bold'
                                    }}
                                    title="Eliminar este grupo de ID"
                                >
                                    ×
                                </button>

                                <div className="report-info-col">
                                    <div className="report-id-selector-container">
                                        <div className="report-pill-wrapper">
                                            {/* Selector Opción Antes */}
                                            <label className={`report-pill-label ${row.idSeleccionado === row.idAntes ? 'active-antes' : ''}`}>
                                                <input 
                                                    type="radio" 
                                                    name={radioGroupKey} 
                                                    checked={row.idSeleccionado === row.idAntes} 
                                                    onChange={() => handleIdSelection(row.idOriginal, row.idAntes)} 
                                                />
                                                A: {row.idAntes}
                                            </label>

                                            {/* Selector Opción Después */}
                                            <label className={`report-pill-label ${row.idSeleccionado === row.idDespues ? 'active-despues' : ''}`}>
                                                <input 
                                                    type="radio" 
                                                    name={radioGroupKey} 
                                                    checked={row.idSeleccionado === row.idDespues} 
                                                    onChange={() => handleIdSelection(row.idOriginal, row.idDespues)} 
                                                />
                                                D: {row.idDespues}
                                            </label>

                                            {/* Input manual de ID */}
                                            <input 
                                                type="text" 
                                                value={row.idSeleccionado} 
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    setPreviewData(prev => prev.map(r => r.idOriginal === row.idOriginal ? { ...r, idSeleccionado: val } : r));
                                                }} 
                                                onBlur={(e) => handleIdSelection(row.idOriginal, e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter') handleIdSelection(row.idOriginal, e.target.value);
                                                }}
                                                className="report-manual-input" 
                                            />
                                        </div>
                                    </div>

                                    <div style={{ paddingRight: '25px' }}><b>Ubicación:</b> {row.ubi}</div>
                                    
                                    {/* Selector de Fecha */}
                                    <input 
                                        type="date" 
                                        value={row.fecha} 
                                        className="report-date-input" 
                                        onChange={(e) => handleDateChange(row.idOriginal, e.target.value)} 
                                    />

                                    {/* AVISO Y OPCIÓN DE EDICIÓN RÁPIDA CON AUTO-EMPAREJAMIENTO GLOBAL */}
                                    {isOmitted && (
                                        <div style={{ marginTop: '8px', padding: '6px 10px', background: '#fef2f2', border: '1px dashed #f87171', borderRadius: '6px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                            <span style={{ fontSize: '11px', color: '#dc2626', fontWeight: '600' }}>
                                                ⚠️ Hay foto(s) omitida(s). Reasigna su ID (si coincide con otro en cualquier página, se emparejarán):
                                            </span>
                                            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                                                <input 
                                                    type="text"
                                                    value={customIdValue}
                                                    onChange={(e) => handleCustomIdChange(row.idOriginal, e.target.value)}
                                                    placeholder="Nuevo ID..."
                                                    style={{ padding: '3px 6px', fontSize: '11px', borderRadius: '4px', border: '1px solid #cbd5e1', width: '100px' }}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => handleSaveAndMergeCustomId(row.idOriginal)}
                                                    style={{ background: '#3b82f6', color: '#fff', border: 'none', padding: '3px 8px', borderRadius: '4px', fontSize: '10px', cursor: 'pointer', fontWeight: '600' }}
                                                >
                                                    Actualizar / Emparejar
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                                
                                {/* 🖼️ CUADRÍCULA DE FOTOS CON ACCIONES INDIVIDUALES (ELIMINAR Y MOVER) */}
                                <div className="report-grid-fotos">
                                    {row.fotos.map((foto, fotoIdx) => (
                                        <div 
                                            key={fotoIdx} 
                                            className="report-foto-item" 
                                            style={{ 
                                                position: 'relative', 
                                                display: 'flex', 
                                                flexDirection: 'column', 
                                                alignItems: 'center', 
                                                gap: '4px', 
                                                background: '#f8fafc', 
                                                padding: '4px', 
                                                borderRadius: '6px', 
                                                
                                            }}
                                        >
                                            
                                            {/* ❌ Botón para eliminar SOLO ESTA FOTO individualmente */}
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setPreviewData(prev => prev.map(item => {
                                                        if (item.idOriginal !== row.idOriginal) return item;
                                                        const nuevasFotos = item.fotos.filter((_, fIdx) => fIdx !== fotoIdx);
                                                        return { ...item, fotos: nuevasFotos };
                                                    }).filter(item => item.fotos.length > 0));
                                                }}
                                                style={{
                                                    position: 'absolute', top: '2px', right: '2px',  color: '#000000', border: 'none', borderRadius: '50%', width: '16px', height: '16px', fontSize: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2
                                                }}
                                                title="Eliminar esta foto individualmente"
                                            >
                                                ×
                                            </button>

                                            {foto.blobData ? (
                                                <img 
                                                    src={foto.blobData} 
                                                    alt="Preview" 
                                                    className="report-img-thumbnail" 
                                                    style={{ width: '55px', height: '55px', objectFit: 'cover', borderRadius: '4px', display: 'block', border: '1px solid #ccc' }}
                                                />
                                            ) : (
                                                <div style={{ width: '55px', height: '55px', background: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '9px', color: '#64748b', borderRadius: '4px' }}>
                                                    Sin imagen
                                                </div>
                                            )}
                                            
                                            {/* Selector de Rol de la Fotografía */}
                                            <select 
                                                className="report-select-rol" 
                                                value={foto.rol} 
                                                onChange={(e) => handleRoleChange(row.idOriginal, fotoIdx, e.target.value)}
                                                style={{ fontSize: '10px', width: '65px' }}
                                            >
                                                <option value="antes">Antes</option>
                                                <option value="despues">Después</option>
                                                <option value="ninguno">Omitir</option>
                                            </select>

                                            {/* 🔀 Botón para mover esta foto específica a cualquier otro ID (Global) */}
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const destinoId = prompt("Introduce el ID de destino al que deseas mover esta foto:");
                                                    if (!destinoId) return;
                                                    const cleanDestino = destinoId.trim().toUpperCase();

                                                    setPreviewData(prev => {
                                                        let copia = JSON.parse(JSON.stringify(prev));
                                                        const origenItem = copia.find(r => r.idOriginal === row.idOriginal);
                                                        if (!origenItem) return prev;
                                                        
                                                        const [fotoMovida] = origenItem.fotos.splice(fotoIdx, 1);

                                                        let destinoItem = copia.find(r => r.idSeleccionado.toUpperCase() === cleanDestino || r.idOriginal.toUpperCase() === cleanDestino);

                                                        if (destinoItem) {
                                                            destinoItem.fotos.push(fotoMovida);
                                                        } else {
                                                            copia.push({
                                                                idOriginal: cleanDestino,
                                                                idSeleccionado: cleanDestino,
                                                                idAntes: cleanDestino,
                                                                idDespues: cleanDestino,
                                                                ubi: origenItem.ubi,
                                                                fecha: origenItem.fecha,
                                                                fotos: [{ ...fotoMovida, rol: 'antes' }]
                                                            });
                                                        }

                                                        return copia.filter(r => r.fotos.length > 0);
                                                    });
                                                }}
                                                style={{
                                                    background: '#3b83f61e', color: '#0707079d', border: 'none', borderRadius: '5px', fontSize: '9px', padding: '2px 4px', width: '100%', fontWeight: '600'
                                                }}
                                                title="Mover esta foto a otro ID"
                                            >
                                                Mover ID
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        );
                    })}

                    {/* Controles de Paginación Inferior */}
                    {totalPages > 1 && (
                        <div className="report-pagination-wrapper">
                            <button 
                                onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                                disabled={safeCurrentPage === 1}
                                className="report-pagination-btn"
                            >
                                Anterior
                            </button>
                            <span className="report-pagination-info">
                                Página {safeCurrentPage} de {totalPages}
                            </span>
                            <button 
                                onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                                disabled={safeCurrentPage === totalPages}
                                className="report-pagination-btn"
                            >
                                Siguiente
                            </button>
                        </div>
                    )}
                </>
            ) : (
                <div style={{ textAlign: 'center', padding: '30px', color: '#64748b', fontSize: '14px' }}>
                    Oops! No veo un ID {searchTerm}
                </div>
            )}
        </div>
    );
};

export default ReportItemList;