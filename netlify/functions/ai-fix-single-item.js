// Archivo: netlify/functions/ai-fix-single-item.js
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.VITE_GEMINI_API_KEY });

export const handler = async (event, context) => {
  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json"
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers: corsHeaders, body: JSON.stringify({ message: "CORS OK" }) };
  }

  if (event.httpMethod !== "POST") {
    return { statusCode: 405, headers: corsHeaders, body: JSON.stringify({ error: "Method Not Allowed" }) };
  }

  let fallbackId = "";
  let fallbackFecha = "";

  try {
    const bodyData = JSON.parse(event.body || "{}");
    const { item } = bodyData;

    if (!item) {
      return { statusCode: 400, headers: corsHeaders, body: JSON.stringify({ error: "Faltan datos del ítem" }) };
    }

    fallbackId = item.idOriginal || item.idSeleccionado || "";
    fallbackFecha = item.fecha || "";

    let contentsArray = [];
    
    // 📸 ADJUNTAR TODAS LAS FOTOS DISPONIBLES AL PROMPT DE GEMINI
    if (item.fotosBase64 && Array.isArray(item.fotosBase64) && item.fotosBase64.length > 0) {
      item.fotosBase64.forEach((foto) => {
        if (foto.blobData) {
          contentsArray.push({
            inlineData: { 
              mimeType: "image/jpeg", 
              data: foto.blobData.replace(/^data:image\/\w+;base64,/, "") 
            }
          });
        }
      });
    } else if (item.imagenAntesBase64) {
      contentsArray.push({
        inlineData: { 
          mimeType: "image/jpeg", 
          data: item.imagenAntesBase64.replace(/^data:image\/\w+;base64,/, "") 
        }
      });
    }

    // Contexto de IDs válidos para emparejamiento inteligente
    const idsValidosStr = item.contextoIdsValidos && item.contextoIdsValidos.length > 0 
      ? item.contextoIdsValidos.join(", ") 
      : "Ninguno especificado";

    contentsArray.push(`
    Eres un inspector experto en sistemas de detección de incendios (Johnson Controls / FADS). Analiza las imágenes adjuntas de este dispositivo.
    - ID registrado actualmente: "${fallbackId}".
    - Lista de IDs válidos de la base de datos del proyecto: [${idsValidosStr}].

    INSTRUCCIONES OBLIGATORIAS DE CORRECCIÓN Y UNIFICACIÓN:
    1. Lee el texto visible en la etiqueta del dispositivo o revisa la nomenclatura del ID actual.
    2. SI EL ID TIENE SUFIJOS PRUEBA/TEMPORALES (como '-T', '-1', etc.) o faltan ceros/caracteres, DEBES REMOVER EL SUFIJO Y ELEGIR EL ID LIMPIO CORRESPONDIENTE DE LA LISTA DE IDs VÁLIDOS (ejemplo: si el ID es 'P16L1M023-T' pero en la lista existe 'P16L1M023', DEBES DEVOLVER 'P16L1M023').
    3. Tu objetivo principal es UNIFICAR registros idénticos para que compartan la misma clave primaria y el sistema pueda fusionar sus fotos.

    Devuelve estrictamente un objeto JSON plano con este formato exacto (sin bloques de código markdown ni explicaciones adicionales):
    {"correctedId": "VALOR_CORREGIDO_Y_UNIFICADO", "assignedDate": "${fallbackFecha || '2026-10-22'}"}
    `);

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: contentsArray,
    });

    let rawText = response.text ? response.text.trim() : "";
    rawText = rawText.replace(/```json/g, "").replace(/```/g, "").trim();

    const parsedData = JSON.parse(rawText);

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify(parsedData),
    };

  } catch (error) {
    console.error("Error crítico en ai-fix-single-item:", error);
    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify({ 
        correctedId: fallbackId, 
        assignedDate: fallbackFecha 
      }),
    };
  }
};