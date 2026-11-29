export const REIMBURSEMENT_BPMN_XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
                  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
                  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
                  xmlns:di="http://www.omg.org/spec/DD/20100524/DI"
                  xmlns:flowable="http://flowable.org/bpmn"
                  id="Definitions_Reimbursement"
                  targetNamespace="http://flowable.org/bpmn20">
  <bpmn:process id="reimbursement-process" name="Klaim &amp; Approval Reimbursement (Potong Saldo Petty Cash)" isExecutable="true">
    <bpmn:startEvent id="StartEvent_Reimbursement" name="Pengajuan Reimbursement"/>
    <bpmn:sequenceFlow id="Flow_RB_Start" sourceRef="StartEvent_Reimbursement" targetRef="Task_Manager"/>

    <bpmn:userTask id="Task_Manager" name="Approval Atasan Langsung"
                   flowable:candidateGroups="manager,supervisor,hr_manager,superadmin">
      <bpmn:documentation>Persetujuan atasan langsung atas klaim biaya operasional karyawan.</bpmn:documentation>
    </bpmn:userTask>
    <bpmn:sequenceFlow id="Flow_RB_Mgr_Gw" sourceRef="Task_Manager" targetRef="Gateway_Manager"/>
    <bpmn:exclusiveGateway id="Gateway_Manager" name="Keputusan Atasan"/>
    <bpmn:sequenceFlow id="Flow_RB_Mgr_OK" name="Disetujui" sourceRef="Gateway_Manager" targetRef="Task_FinanceVerify">
      <bpmn:conditionExpression>\${approved == true}</bpmn:conditionExpression>
    </bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="Flow_RB_Mgr_No" name="Ditolak" sourceRef="Gateway_Manager" targetRef="End_Rejected">
      <bpmn:conditionExpression>\${approved == false}</bpmn:conditionExpression>
    </bpmn:sequenceFlow>

    <bpmn:userTask id="Task_FinanceVerify" name="Verifikasi Nota &amp; Finance"
                   flowable:candidateGroups="hr_manager,admin,superadmin">
      <bpmn:documentation>Verifikasi kwitansi dan sumber dana (Potong Petty Cash GA/Sales atau Transfer Finance).</bpmn:documentation>
    </bpmn:userTask>
    <bpmn:sequenceFlow id="Flow_RB_Fin_Gw" sourceRef="Task_FinanceVerify" targetRef="Gateway_Finance"/>
    <bpmn:exclusiveGateway id="Gateway_Finance" name="Keputusan Finance"/>
    <bpmn:sequenceFlow id="Flow_RB_Fin_OK" name="Disetujui" sourceRef="Gateway_Finance" targetRef="Task_Disbursement">
      <bpmn:conditionExpression>\${approved == true}</bpmn:conditionExpression>
    </bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="Flow_RB_Fin_No" name="Ditolak" sourceRef="Gateway_Finance" targetRef="End_Rejected">
      <bpmn:conditionExpression>\${approved == false}</bpmn:conditionExpression>
    </bpmn:sequenceFlow>

    <bpmn:userTask id="Task_Disbursement" name="Pencairan &amp; Pengurangan Pemakaian"
                   flowable:candidateGroups="hr_manager,admin,superadmin">
      <bpmn:documentation>Pencairan reimbursement dan pengurangan saldo PettyCashFund bila sumber dana Potong Petty Cash.</bpmn:documentation>
    </bpmn:userTask>
    <bpmn:sequenceFlow id="Flow_RB_Disb_End" sourceRef="Task_Disbursement" targetRef="End_Disbursed"/>

    <bpmn:endEvent id="End_Disbursed" name="Reimbursement Cair"/>
    <bpmn:endEvent id="End_Rejected" name="Reimbursement Ditolak"/>
  </bpmn:process>

  <bpmndi:BPMNDiagram id="BPMNDiagram_Reimbursement">
    <bpmndi:BPMNPlane id="BPMNPlane_Reimbursement" bpmnElement="reimbursement-process">
      <bpmndi:BPMNShape id="StartEvent_Reimbursement_di" bpmnElement="StartEvent_Reimbursement"><dc:Bounds x="80" y="162" width="36" height="36"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Task_Manager_di" bpmnElement="Task_Manager"><dc:Bounds x="170" y="140" width="160" height="80"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Gateway_Manager_di" bpmnElement="Gateway_Manager" isMarkerVisible="true"><dc:Bounds x="370" y="155" width="50" height="50"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Task_FinanceVerify_di" bpmnElement="Task_FinanceVerify"><dc:Bounds x="470" y="140" width="160" height="80"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Gateway_Finance_di" bpmnElement="Gateway_Finance" isMarkerVisible="true"><dc:Bounds x="670" y="155" width="50" height="50"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Task_Disbursement_di" bpmnElement="Task_Disbursement"><dc:Bounds x="770" y="140" width="160" height="80"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="End_Disbursed_di" bpmnElement="End_Disbursed"><dc:Bounds x="980" y="162" width="36" height="36"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="End_Rejected_di" bpmnElement="End_Rejected"><dc:Bounds x="530" y="290" width="36" height="36"/></bpmndi:BPMNShape>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>
`;
